import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Release no-shows (scanning and check-in round, L03, 2026-12-22). Staff-run only: from tonight's Bookings, once the ride
// has begun, a centred list of the riders not here; from the release time (the start + ns_release_min for the ride's kind,
// 15 by default) the button is in sight and the riders nothing says are coming come ticked. Mark N no-show marks them and
// promotes nobody: the places go to walk-ins at the desk first (owner Q6), then the waitlist in order. Never automatic,
// and it never opens a rider.
const ksa = (ms: number) => new Date(ms).toLocaleString('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit', hour12: false });
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const row = (id: string, qn: number, name: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, session_id: 's0', session_day: 'Friday', session_date: today, queue_num: qn, name, phone: `05500000${qn}0`, customer_id: null,
  group_id: null, status: 'waiting', paid: false, price: 30, walk_in: false, type_preference: 'Hybrid', registered_at: '2026-01-01T10:00:00Z', height: 175, ...extra,
});
const A = 'aaaa1111-0000-4000-8000-000000000001', B = 'bbbb2222-0000-4000-8000-000000000002', C = 'cccc3333-0000-4000-8000-000000000003';
const D = 'dddd4444-0000-4000-8000-000000000004', E = 'eeee5555-0000-4000-8000-000000000005';
const rows = () => [
  row(A, 1, 'Absent Amal', { paid: true }),
  row(B, 2, 'Absent Badr'),
  row(C, 3, 'Late Cala', { srl_at: new Date(Date.now() - 5 * 60000).toISOString(), srl_by: 'Desk' }), // staff marked running late
  row(D, 4, 'Waiting Dana', { status: 'waitlist', waitlist_num: 1 }),
  row(E, 5, 'Riding Eid', { status: 'active', checked_in_at: new Date(Date.now() - 20 * 60000).toISOString() }),
];

let db: Record<string, unknown>[] = [];
async function boot(page: Page, start: string) {
  db = rows();
  const slots = JSON.stringify({ _time: `${start} - 23:59`, _total: 4 });
  const sessions = [{ id: 's0', day: 'Friday', session_date: today, capacity: 4, status: 'open', created_at: 1, bike_slots: slots }];
  await stubSupabase(page, { sessions, bikes: [], queue_entries: db });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded===true');
  await page.evaluate(`setStaffTab('queue');setSfSession('s0')`);
}
function writes(page: Page) {
  const out: { url: string; body: unknown }[] = [];
  page.on('request', (r) => {
    if (r.method() === 'PATCH' && r.url().includes('/rest/v1/queue_entries')) {
      out.push({ url: r.url(), body: r.postDataJSON() });
      const id = (decodeURIComponent(r.url()).match(/id=eq\.([^&]+)/) || [])[1], x = db.find((e) => e.id === id); // the stub's reads see the write
      if (x) Object.assign(x, r.postDataJSON());
    }
    if (r.method() === 'POST' && /rpc\/(staff_give_spot|staff_set_biz)/.test(r.url())) out.push({ url: r.url(), body: r.postDataJSON() });
  });
  return out;
}

test.describe('@staff:bookings release no-shows', () => {
  test('from the release time: in sight, the absent ticked, marked with nobody promoted, walk-ins first then the waitlist', async ({ page }) => {
    await boot(page, '00:00');
    // the release time is the start + this kind's minutes: 0 here, so it has passed whatever the time of day
    await page.evaluate(`S.staffOptions={...(S.staffOptions||{}),biz:{...((S.staffOptions&&S.staffOptions.biz)||_BIZ||{}),ns_release_min:{[_rideKind(_sessGet('s0'))]:0}}};renderStaffQueue()`);
    expect(await page.evaluate(`_nsrBtn('s0',0)`)).toBe(''); // not in the tools as well
    await expect.poll(() => page.evaluate(`_nsrBtn('s0',1).includes('(3)')`)).toBe(true); // the three not here, not the waitlist or the rider out
    await page.evaluate(`_nsrOpen('s0')`);
    const dlg = page.locator('#confirm-modal .nsr-dlg');
    await expect(dlg).toBeVisible();
    await expect(dlg).toHaveAttribute('aria-modal', 'true');
    const boxes = dlg.locator('.nsr-list input[type="checkbox"]');
    await expect(boxes).toHaveCount(3);
    await expect(dlg.locator('.nsr-list li', { hasText: 'Absent Amal' })).toContainText('Paid');
    await expect(dlg.locator('.nsr-list li', { hasText: 'Late Cala' })).toContainText('Desk'); // said why it is not ticked
    expect(await boxes.evaluateAll((b) => b.map((x) => (x as HTMLInputElement).checked))).toEqual([true, true, false]);
    await expect(dlg.locator('.nsr-go')).toHaveText('Mark 2 no-show');
    // a tick changes the count in place, the box keeps the focus
    await boxes.nth(2).check();
    await expect(dlg.locator('.nsr-go')).toHaveText('Mark 3 no-show');
    await boxes.nth(2).uncheck();
    await expect(dlg.locator('.nsr-go')).toHaveText('Mark 2 no-show');
    expect(await page.evaluate(`S._ciId||null`)).toBeNull();
    const w = writes(page);
    await dlg.locator('.nsr-go').click();
    await expect(dlg.locator('.nsr-done')).toHaveText('2 marked no-show.');
    const ns = w.filter((x) => x.url.includes('queue_entries') && (x.body as Record<string, unknown>).status === 'noshow');
    expect(ns.map((x) => decodeURIComponent(x.url).match(/id=eq\.([^&]+)/)![1]).sort()).toEqual([A, B]);
    expect(w.some((x) => /staff_give_spot/.test(x.url) || (x.body as Record<string, unknown>).status === 'waiting')).toBe(false); // nobody promoted
    expect(await page.evaluate(`getQueue().find(e=>e.id==='${D}').status`)).toBe('waitlist');
    await expect(dlg.locator('.nsr-free')).toHaveText('2 places free: offer to walk-ins at the desk first');
    await expect(dlg.locator('.nsr-walk')).toHaveText('+ Walk-in');
    await expect(dlg.locator('.nsr-wl')).toHaveText('Then the waitlist (1)');
    expect(await page.evaluate(`S._ciId||null`)).toBeNull(); // no rider opened by itself
    await dlg.locator('.nsr-wl').click();
    await expect(page.locator('#wlo-title')).toBeVisible(); // the waitlist in order, staff give the place
    await expect(page.locator('#confirm-modal')).toContainText('Waiting Dana');
    expect(await page.evaluate(`_nsrBtn('s0',1).includes('(1)')`)).toBe(true); // the rider running late is still expected
  });

  test('before the release time: in the Session tools, nothing ticked, and Mark with none says why', async ({ page }) => {
    const now = Date.now();
    const hm = ksa(now - 60000);
    test.skip(hm > ksa(now), 'the KSA day just turned');
    await boot(page, hm);
    expect(await page.evaluate(`_nsrBtn('s0',1)`)).toBe('');
    expect(await page.evaluate(`_nsrBtn('s0',0).includes('Release no-shows')`)).toBe(true);
    await page.evaluate(`_nsrOpen('s0')`);
    const dlg = page.locator('#confirm-modal .nsr-dlg');
    await expect(dlg.locator('.nsr-early')).toBeVisible();
    const rel = await page.evaluate(`fmt12h(_fmtD(new Date(_nsrAt(_sessGet('s0'))),{timeZone:KSA_TZ,hour:'2-digit',minute:'2-digit',hour12:false},'en-GB'))`);
    await expect(dlg).toContainText(`release from ${rel}`);
    expect(await page.evaluate(`_nsrAt(_sessGet('s0'))-Date.now()`)).toBeGreaterThan(12 * 60000); // the start + 15 minutes
    expect(await dlg.locator('.nsr-list input:checked').count()).toBe(0);
    const w = writes(page);
    await dlg.locator('.nsr-go').click(); // never greyed: the tap says why
    await expect(dlg.locator('.set-err')).toHaveText('Tick the riders who did not come.');
    expect(w.length).toBe(0);
    await dlg.locator('.nsr-head button').click(); // Tick all
    await expect(dlg.locator('.nsr-go')).toHaveText('Mark 3 no-show');
    await dlg.locator('.bdg-x').click();
    await expect(page.locator('#confirm-modal')).toBeHidden();
    expect(w.length).toBe(0);
  });

  test('an admin sets the release minutes for the ride kind from the dialog', async ({ page }) => {
    await boot(page, '00:00');
    // the database answers with the merged settings, as staff_set_biz does
    await page.route('**/rest/v1/rpc/staff_set_biz', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.request().postDataJSON().p_patch) }));
    await page.evaluate(`_nsrOpen('s0')`);
    const w = writes(page);
    const f = page.locator('#confirm-modal .nsr-min input');
    await f.fill('30');
    await f.press('Tab');
    await expect.poll(() => w.filter((x) => /staff_set_biz/.test(x.url)).length).toBe(1);
    const kind = await page.evaluate(`_rideKind(_sessGet('s0'))`);
    expect((w.find((x) => /staff_set_biz/.test(x.url))!.body as { p_patch: Record<string, unknown> }).p_patch).toEqual({ ns_release_min: { [kind as string]: 30 } });
    await expect.poll(() => page.evaluate(`_nsrMin(_sessGet('s0'))`)).toBe(30);
    await expect(page.locator('#confirm-modal .nsr-dlg')).toContainText('Release time for'); // the dialog stays, painted again
  });
});
