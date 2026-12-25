import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// The live ticket code (scanning and check-in round, L07, 2026-12-22; the owner, Q7: riders share screenshots): a booking
// with its secret (queue_entries.ticket_key) shows <ref>.<30 s window>.<mac>, redrawn every 30 s inside the same box (its
// moving line kept); the desk's scanner checks it on the phone: live opens the check-in as a plain ticket does, an old
// code or a wrong tail is a Check with Check in anyway; a plain ref works as before. Also C12: the chat button steps
// aside on the ride day's ticket and the Arabic date line is not clipped. Invented riders only.

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const KEY = '0123456789abcdef0123456789abcdef';
const slots = JSON.stringify({ _time: '00:00 - 23:59', _total: 40 });
const sessions = [{ id: 's0', day: 'Friday', session_date: today, capacity: 40, status: 'open', created_at: 1, bike_slots: slots }];
const ID = 'abcd1234-0000-4000-8000-000000000001';
const row = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: ID, session_id: 's0', session_day: 'Friday', session_date: today, queue_num: 7, name: 'Live Lina', phone: '0550000070',
  customer_id: 'c1', group_id: null, status: 'waiting', paid: true, price: 30, type_preference: 'Hybrid', registered_at: '2026-01-01T10:00:00Z',
  height: 170, ...extra,
});

async function rider(page: Page, q: Record<string, unknown>[], lang = 'en', fx: Record<string, unknown> = {}) {
  await page.addInitScript((l) => {
    localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1');
    (window as unknown as Record<string, unknown>).__noRateGate = true;
  }, lang);
  await stubSupabase(page, { bikes: [], sessions, queue_entries: q, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Live Lina', height: 170 });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`goCustomer('myrides')`);
  await expect(page.locator('#tab-myrides .tk-qr-big .cu-qr-box')).toBeVisible();
}

async function desk(page: Page, q: Record<string, unknown>[], fx: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions, bikes: [], queue_entries: q, ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S.staffTab='queue';S.sfSession='s0';renderStaffQueue();openScanModal()`);
  await expect(page.locator('#scan-msg')).toContainText(/camera/i, { timeout: 15000 });
}
const scan = (page: Page, code: string) => page.evaluate((c) => {
  // @ts-expect-error app global
  _onScanPayload(c);
}, code);
// a live code for this booking at a time (ms), made by the page's own function
const codeAt = (page: Page, ms: number, key = KEY) => page.evaluate(([k, t]) => {
  // @ts-expect-error app global
  return _tcdCode('MMC-7-abcd12', { id: 'abcd1234-0000-4000-8000-000000000001', tkKey: k }, t) as string;
}, [key, ms] as const);

test.describe('@customer:bookings sc ticket: the live code', () => {
  test('the same code as mm-platform for a known vector', async ({ page }) => {
    await page.goto('/');
    const c = await page.evaluate(`_tcdCode('MMC-12-ab12cd',{id:'ab12cdef',tkKey:'${KEY}'},1766400000000)`);
    expect(c).toBe('MMC-12-ab12cd.z203k.f2714d9d');
  });

  test('a booking with its secret shows a live code that turns every 30 s; the line keeps running, the name is the plain ref', async ({ page }) => {
    await rider(page, [row({ ticket_key: KEY })]);
    const box = page.locator('#tab-myrides .tk-qr-big .cu-qr-box');
    const first = await box.getAttribute('data-qr');
    expect(first).toMatch(/^MMC-7-abcd12\.[0-9a-z]+\.[0-9a-f]{8}$/);
    await expect(box.locator('canvas.qr-cv')).toHaveAttribute('aria-label', /MMC-7-abcd12$/);
    await expect(page.locator('#tab-myrides .tk-qr-big .tk-ref')).toHaveText('MMC-7-abcd12');
    // the clock moves on a window: the tick redraws the code in place
    await page.evaluate(`(()=>{const n=Date.now;Date.now=()=>n()+31000;_tcdTick();})()`);
    await expect.poll(() => box.getAttribute('data-qr')).not.toBe(first);
    expect(await box.getAttribute('data-qr')).toBe(await page.evaluate(`_tcdCode('MMC-7-abcd12',getQueue()[0])`));
    await expect(box.locator('svg.qr-live')).toHaveCount(1);
    await expect(box.locator('canvas.qr-cv')).toHaveAttribute('data-p', '1');
  });

  test('a booking without a secret keeps the plain ref', async ({ page }) => {
    await rider(page, [row()]);
    await expect(page.locator('#tab-myrides .tk-qr-big .cu-qr-box')).toHaveAttribute('data-qr', 'MMC-7-abcd12');
  });

  test('C12: on the ride day the chat button steps aside, and the Arabic date line is not clipped', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await rider(page, [row({ ticket_key: KEY })], 'ar', { 'rpc:community_member': true, 'rpc:chat_peek': { ok: true, n: 1 } });
    await expect.poll(() => page.evaluate(`_chtFabOn()`)).toBe(true); // a member: the button would be there
    await expect(page.locator('#cht-fab')).toBeHidden(); // and steps aside for today's code
    const d = page.locator('#tab-myrides .tk-when-d').first();
    const [sw, cw] = await d.evaluate((el) => [el.scrollWidth, el.clientWidth]);
    expect(sw).toBeLessThanOrEqual(cw + 1);
    const card = await page.locator('#tab-myrides .ticket-card').first().boundingBox();
    for (const seg of await d.locator('.tk-seg').all()) {
      const b = await seg.boundingBox();
      expect(b!.x).toBeGreaterThanOrEqual(card!.x);
      expect(b!.x + b!.width).toBeLessThanOrEqual(card!.x + card!.width);
    }
    await page.evaluate(`document.querySelector('#tab-myrides .tk-qr-big').remove()`); // no code of today's on the page: the button is back
    await expect(page.locator('#cht-fab')).toBeVisible();
  });
});

test.describe('@staff:bookings sc ticket: the scanner checks the live code', () => {
  test('a live code opens the check-in like a plain ticket', async ({ page }) => {
    await desk(page, [row({ ticket_key: KEY })]);
    expect(await page.evaluate(`_tcdBase('MMC-12-ab12cd.z203k.f2714d9d')`)).toBe('MMC-12-ab12cd');
    expect(await page.evaluate(`_bookingRefId('MMC-12-ab12cd.z203k.f2714d9d')`)).toBe('ab12cd'); // a scanner gun into the search
    await scan(page, await codeAt(page, Date.now()));
    await expect.poll(() => page.evaluate('S._ciId')).toBe(ID);
  });

  test('an old screenshot is a Check; Check in anyway carries on', async ({ page }) => {
    await desk(page, [row({ ticket_key: KEY })]);
    await scan(page, await codeAt(page, Date.now() - 10 * 60000));
    await expect(page.locator('#scan-banner')).toContainText('old screenshot');
    await expect(page.locator('#scan-banner')).toHaveClass(/warn/);
    expect(await page.evaluate('S._ciId||null')).toBeNull();
    await page.locator('#scan-exception-btn').click();
    await expect(page.locator('#scan-exception-btn')).toHaveCount(0);
    await expect.poll(() => page.evaluate('S._ciId')).toBe(ID);
  });

  test('a tail that is not the booking\'s is a Check; a plain ref and a code with no secret on the phone read as before', async ({ page }) => {
    await desk(page, [row({ ticket_key: KEY })]);
    await scan(page, await codeAt(page, Date.now(), 'ffffffffffffffffffffffffffffffff'));
    await expect(page.locator('#scan-banner')).toContainText('not the live ticket');
    await expect(page.locator('#scan-exception-btn')).toHaveText('Check in anyway');
    await scan(page, 'MMC-7-abcd12');
    await expect.poll(() => page.evaluate('S._ciId')).toBe(ID);
  });

  test('the secret comes from staff_ticket_keys when the row has none (offline after that)', async ({ page }) => {
    await desk(page, [row()], { 'rpc:staff_ticket_keys': { [ID]: KEY } });
    await expect.poll(() => page.evaluate(`JSON.parse(localStorage.getItem('cq_tcd_keys')||'{}').k`)).toEqual({ [ID]: KEY });
    await scan(page, await codeAt(page, Date.now() - 10 * 60000));
    await expect(page.locator('#scan-banner')).toContainText('old screenshot');
  });

  test('no secret anywhere: a live code reads as the plain ticket', async ({ page }) => {
    await desk(page, [row()]);
    await scan(page, await codeAt(page, Date.now() - 10 * 60000));
    await expect.poll(() => page.evaluate('S._ciId')).toBe(ID);
  });
});
