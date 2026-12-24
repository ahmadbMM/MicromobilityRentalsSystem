import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Scanning and check-in round, package measure (2026-12-22): a check-in line says how it was made and how long it took
// (M01), a failed scan goes to the device's queue and on to staff_scan_log_add with nothing about the rider (M02), a
// ride's desk report (M04) and Check this phone (L02). Invented riders only; the rides are today's in Riyadh.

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
const A = 'aaaa1111-0000-4000-8000-000000000001', B = 'bbbb2222-0000-4000-8000-000000000002', T = 'ffff6666-0000-4000-8000-000000000006';
const D = 'dddd4444-0000-4000-8000-000000000004';
const ago = (m: number) => new Date(Date.now() - m * 60000).toISOString();
const rows = () => [
  row(A, 1, 'Paid Amal'),
  row(B, 2, 'Row Basma'),
  row(D, 4, 'Owing Dana', { status: 'active', paid: false, price: 50, checked_in_at: ago(30) }),
  row('e1', 5, 'Early Eid', { status: 'active', checked_in_at: ago(29) }),
  row('e2', 6, 'Early Ezz', { status: 'done', checked_in_at: ago(25) }),
  row(T, 7, 'Tomorrow Tariq', { session_id: 's1', session_day: 'Saturday', session_date: tomorrow }),
];

type Sent = { actions: Record<string, unknown>[]; scanLog: Record<string, unknown>[]; report: number };
async function boot(page: Page, fixtures: Record<string, unknown> = {}): Promise<Sent> {
  await stubSupabase(page, { sessions, bikes: [], queue_entries: rows(), ...fixtures });
  const sent: Sent = { actions: [], scanLog: [], report: 0 };
  page.on('request', (r) => {
    const u = r.url();
    try {
      if (r.method() === 'POST' && u.includes('/rest/v1/staff_actions')) { const b = r.postDataJSON(); sent.actions.push(...(Array.isArray(b) ? b : [b])); }
      if (u.includes('/rest/v1/rpc/staff_scan_log_add')) sent.scanLog.push(r.postDataJSON());
      if (u.includes('/rest/v1/rpc/staff_desk_report')) sent.report++;
    } catch { /* no body */ }
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`(async()=>{S._staffAuthed=true;await loadData();})()`);
  return sent;
}
async function openScanner(page: Page) {
  await page.evaluate(`S.staffTab='queue';S.sfSession='s0';renderStaffQueue();openScanModal()`);
  await expect(page.locator('#scan-msg')).toContainText(/camera/i, { timeout: 15000 }); // headless has no camera: its error first
}
const scan = (page: Page, code: string) => page.evaluate((c) => {
  // @ts-expect-error app global
  _onScanPayload(c);
}, code);
const checkinLine = (s: Sent, id: string) => s.actions.find((a) => a.kind === 'checkin' && a.entity_id === id);

test.describe('@staff:bookings sc measure: how a check-in was made', () => {
  test('M01: a ticket read by the camera and confirmed in the drawer logs via cam and its seconds; a row tap logs via row', async ({ page }) => {
    const sent = await boot(page);
    await openScanner(page);
    await page.evaluate(`_scanStream={getTracks:()=>[]}`); // the camera is running
    await scan(page, 'MMC-1-aaaa1111');
    await expect(page.locator('#ci-confirm')).toBeVisible();
    await page.evaluate(`S._tmbT['ci:${A}']=Date.now()-7000`); // opened seven seconds ago
    await page.locator('#ci-confirm').click();
    await expect.poll(() => checkinLine(sent, A)).toBeTruthy();
    expect(checkinLine(sent, A)!.via).toBe('cam');
    expect(Number(checkinLine(sent, A)!.secs)).toBeGreaterThanOrEqual(7);
    expect(Number(checkinLine(sent, A)!.secs)).toBeLessThan(15);
    expect(String(checkinLine(sent, A)!.action)).toContain('Paid Amal'); // the words stay as they were

    await expect(page.locator('#scan-modal [role="dialog"]')).toBeVisible(); // Keep scanning brings the camera back 80 ms after the Confirm: closed before that, it came back over the next drawer
    await page.evaluate(`_scanStream=null;closeScanModal(false);showCheckinModal('${B}')`);
    await page.locator('#ci-confirm').click();
    await expect.poll(() => checkinLine(sent, B)).toBeTruthy();
    expect(checkinLine(sent, B)!.via).toBe('row');
  });

  test('M01: a database without the columns takes the line without via and secs, and keeps its kind', async ({ page }) => {
    await stubSupabase(page, { sessions, bikes: [], queue_entries: rows() });
    const tries: Record<string, unknown>[] = [];
    await page.route(/\/rest\/v1\/staff_actions/, async (route) => {
      const r = route.request();
      if (r.method() !== 'POST') return route.fallback();
      const b = r.postDataJSON();tries.push(b);
      if ('via' in b) return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST204', message: "Could not find the 'via' column of 'staff_actions' in the schema cache" }) });
      return route.fulfill({ status: 201, contentType: 'application/json', body: '[]' });
    });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`(async()=>{S._staffAuthed=true;await loadData();})()`);
    await page.evaluate(`logAction('Check in: #1 Paid Amal',{k:'checkin',e:'booking',id:'${A}',via:'gun'})`);
    await expect.poll(() => tries.length).toBe(2);
    expect(tries[1]).toMatchObject({ kind: 'checkin', entity_id: A });
    expect('via' in tries[1]).toBe(false);
    expect(await page.evaluate('S._scmCols')).toBe(false); // said once for the page
  });
});

test.describe('@staff:bookings sc measure: failed scans', () => {
  test('M02: unknown, other-day and foreign codes are queued with their reason and sent in one batch, nothing about the rider', async ({ page }) => {
    const sent = await boot(page, { 'rpc:staff_scan_log_add': 3 });
    await openScanner(page);
    await page.evaluate(`localStorage.removeItem('cq_scl')`); // the headless camera's own error is not this test's
    await scan(page, 'MMC-9-zzzz9999');
    await scan(page, 'MMC-7-ffff6666');
    await scan(page, 'hello world');
    await scan(page, 'MMC-1-aaaa1111'); // a good one: not logged
    const q = await page.evaluate(`JSON.parse(localStorage.getItem('cq_scl')||'[]')`) as Record<string, unknown>[];
    expect(q.map((x) => x.reason)).toEqual(['not_found', 'other_day', 'not_ours']);
    expect(q.every((x) => x.session_id === 's0' && typeof x.ms === 'number')).toBe(true);
    expect(JSON.stringify(q)).not.toMatch(/Tariq|zzzz|ffff|hello/);
    await page.evaluate(`_scmSend()`);
    await expect.poll(() => sent.scanLog.length).toBe(1);
    expect((sent.scanLog[0].p_rows as unknown[]).length).toBe(3);
    await expect.poll(() => page.evaluate(`localStorage.getItem('cq_scl')`)).toBeNull();
  });

  test('M02: a database without staff_scan_log_add lets the queue go', async ({ page }) => {
    await boot(page, { 'rpc:staff_scan_log_add': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.staff_scan_log_add in the schema cache' } } });
    await openScanner(page);
    await scan(page, 'MMC-9-zzzz9999');
    await page.evaluate(`_scmSend()`);
    await expect.poll(() => page.evaluate(`localStorage.getItem('cq_scl')`)).toBeNull();
    expect(await page.evaluate('S._scmOff')).toBe(true);
  });
});

test.describe('@staff:bookings sc measure: desk report and Check this phone', () => {
  test('M04: the desk report gives ways in, the Express share, failed scans, the busiest ten minutes and what is owed', async ({ page }) => {
    const sent = await boot(page, { 'rpc:staff_desk_report': { ways: [{ v: 'express', n: 1, med: null }, { v: 'cam', n: 2, med: 21 }], fails: [{ r: 'other_day', n: 4 }] } });
    await page.evaluate(`S._rxTap=h=>{window.__rep=h;return true;}`);
    await page.evaluate(`_scmRepOpen('s0')`);
    await expect.poll(() => page.evaluate('!!window.__rep')).toBe(true);
    const html = await page.evaluate('window.__rep') as string;
    expect(sent.report).toBe(1);
    expect(html).toContain('Desk report');
    expect(html).toContain('33%'); // 1 of 3 by Express
    expect(html).toMatch(/Camera<\/td><td>2<\/td><td>21/);
    expect(html).toMatch(/Another day<\/td><td>4/);
    expect(html).toMatch(/<span class="total-num">3 <small>/); // three check-ins inside ten minutes
    expect(html).toContain('Owed at close');
  });

  test('M04: on a database without the report it shows this phone\'s own lines and says so', async ({ page }) => {
    await boot(page, { 'rpc:staff_desk_report': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.staff_desk_report in the schema cache' } } });
    await page.evaluate(`S.fullLog.push({ts:Date.now(),label:'x',by:'S',m:{kind:'checkin',entity:'booking',entity_id:'e1',via:'search',secs:12}});S._rxTap=h=>{window.__rep=h;return true;}`);
    await page.evaluate(`_scmRepOpen('s0')`);
    await expect.poll(() => page.evaluate('!!window.__rep')).toBe(true);
    const html = await page.evaluate('window.__rep') as string;
    expect(html).toMatch(/Search<\/td><td>1<\/td><td>12/);
    expect(html).toContain('this phone’s check-ins only');
  });

  test('L02: Check this phone lists its checks, centred, and the test ticket read by the scanner marks it ready', async ({ page }) => {
    await boot(page);
    await page.evaluate(`setStaffTab('settings')`);
    await page.locator('#set-scm').click();
    const dlg = page.locator('#desk-sheet [role="dialog"]');
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText('Ticket reader');
    await expect(dlg.locator('.scm-li')).toHaveCount(6);
    await expect(dlg.locator('.scm-li').nth(5)).toContainText('Not scanned yet');
    const box = await dlg.boundingBox(), vw = page.viewportSize()!;
    expect(Math.abs(box!.x + box!.width / 2 - vw.width / 2)).toBeLessThan(4); // centred
    await dlg.getByRole('button', { name: 'Scan the test ticket' }).click();
    await expect(page.locator('#scan-modal [role="dialog"]')).toBeVisible();
    await scan(page, 'MMT-dabc123');
    await expect(page.locator('#scan-banner')).toHaveClass(/scan-bn-ok/);
    await expect(page.locator('#scan-banner')).toContainText('This phone is ready');
    await page.evaluate(`closeScanModal(false);_scmChkOpen()`);
    await expect(page.locator('#desk-sheet .scm-li').nth(5)).toHaveClass(/scm-ok/);
  });
});
