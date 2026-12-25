import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, staffReady, waitForSb } from './helpers/supabase';

// The rail's and the bell's numbers in one request (perf-staff-live-7, 2026-12-26, migration 20261226190000):
// staff_rail_counts answers a number per section and, where the bell lists the rows, a stamp; a section's own reader runs
// only when its stamp moved. A database without it, a key it leaves out and the first-names-only desk keep the old readers.
// Invented names only.

const AT = '2099-05-05T10:00:00+00:00';
const HELD = [{ friend_id: 'c1', referrer_id: 'c2', created_at: AT, device: 'd', held: true }];
const TSM = { on: true, counts: { pending: 1 }, items: [{ id: 7, status: 'pending', display_name: 'Lina', created_at: AT }] };
const SFS = { counts: { new: 1 }, items: [{ id: 9, status: 'new', kind: 'crash', rider_name: 'Omar', created_at: AT }] };
const rail = (over: Record<string, unknown> = {}) => ({
  referrals: { n: 1, sig: 'r1' }, apps: { ca: 4, la: 2 }, badgereq: { n: 0, total: 0 }, ask: { n: 3 }, testimonials: { n: 1, sig: 't1' },
  chat: { n: 1, sig: 'c1' }, safety: { n: 1, sig: 's1' }, care: { n: 0, late: false, sig: '0|0|0', since: new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10) },
  marks: { sig: 'm1' }, merch: { n: 5 }, custombikes: { n: 6 }, claims: { n: 1, sig: 'd1' }, workshop: { at: null }, messages: { at: null },
  ambassadors: { at: null, red_at: null }, vendors: { n: 2, at: AT, fb_at: null, late: 'l1' }, ...over,
});
type Answer = { status: number; body: unknown };
const ABSENT: Answer = { status: 404, body: { code: 'PGRST202', message: 'Could not find the function public.staff_rail_counts in the schema cache' } };

async function boot(page: Page, role: string, answer: () => Answer) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], referrals: HELD,
    hub_chat: [{ id: 3, customer_id: 'c1', created_at: AT, reports: 1, checked_at: null }],
    ride_distances: [{ id: 5, customer_id: 'c1', km: 40, created_at: AT, status: 'pending' }],
    'rpc:staff_testimonials': TSM, 'rpc:staff_safety_list': SFS, 'rpc:staff_ask_pending': 3, 'rpc:staff_care_cases': [], 'rpc:staff_care_marks': [],
    'rpc:staff_care_counts': { n: 0, late: false, sig: '0|0|0' }, 'rpc:staff_merch_orders': [{ id: 1 }], 'rpc:staff_custom_bike_list': [{ id: 1 }, { id: 2 }] });
  await page.route(/\/rest\/v1\/rpc\/staff_rail_counts\b/, async (route) => {
    const a = answer();
    await route.fulfill({ status: a.status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(a.body) });
  });
  await page.addInitScript((r) => { localStorage.setItem('cq_staff', '1'); localStorage.setItem('cq_op_name', 'Spec Staff'); localStorage.setItem('cq_role', r); }, role);
  await page.goto('/bookings');
  await staffReady(page);
  await waitForSb(page);
  const asked: string[] = [];
  let last = 0;
  page.on('request', (r) => { const m = /\/rest\/v1\/((?:rpc\/)?[a-z_]+)/.exec(r.url()); if (m && r.method() !== 'OPTIONS') { asked.push(m[1]); last = Date.now(); } });
  // One round of the section polls, and everything it asked; the readers' own times are cleared, as five minutes would.
  const tick = async (full = false) => {
    asked.length = 0; last = Date.now();
    await page.evaluate(`S._staffAuthed=true;['_tsmCAt','_sfsCAt','_chsCAt','_crCAt','_askCAt','_mrcCAt','_cbkCAt'].forEach(k=>{S[k]=0;});_secPolls(${full})`);
    await expect.poll(() => page.evaluate(`!S._railBusy`)).toBe(true);
    await expect.poll(() => Date.now() - last, { intervals: [100], timeout: 20_000 }).toBeGreaterThan(700); // the reads wait in lanes: quiet, then all are out
    return [...asked].sort();
  };
  return { tick };
}
const ROWS = ['hub_chat', 'referrals', 'ride_distances', 'rpc/staff_safety_list', 'rpc/staff_testimonials'];
const COUNTS = ['community_applications', 'learn_applications', 'rpc/staff_ask_pending', 'rpc/staff_care_counts', 'rpc/staff_custom_bike_list', 'rpc/staff_merch_orders'];

test.describe('@staff:rail one request for the menu\'s numbers', () => {
  test('one ask fills every number, and a section\'s rows are read again only when its stamp moved', async ({ page }) => {
    let now = rail();
    const { tick } = await boot(page, 'admin', () => ({ status: 200, body: now }));
    const first = await tick();
    expect(first.filter((x) => x === 'rpc/staff_rail_counts')).toHaveLength(1);
    for (const x of ROWS) expect(first, x).toContain(x);              // the bell's rows, once
    for (const x of COUNTS) expect(first, x).not.toContain(x);        // a bare number is not asked for again
    expect(await page.evaluate(`[S._askN,S._mrcN,S._cbkN,S._caWaitN,S._laWaitN,S._tsmN,S._sfsN,S._chsN,S._vendorPN,S._refHeld.length,S._dbdWait.length,S._sfsUrg.length]`))
      .toEqual([3, 5, 6, 4, 2, 1, 1, 1, 2, 1, 1, 1]);

    const second = await tick();                                       // nothing moved
    for (const x of [...ROWS, ...COUNTS, 'rpc/staff_care_marks', 'rpc/staff_care_cases', 'vendor_bookings']) expect(second, x).not.toContain(x);
    expect(second).toContain('rpc/staff_rail_counts');

    now = rail({ safety: { n: 1, sig: 's2' }, ask: { n: 0 }, marks: { sig: 'm2' } });
    const third = await tick();
    expect(third.filter((x) => ROWS.includes(x))).toEqual(['rpc/staff_safety_list']);
    expect(third).toContain('rpc/staff_care_marks');
    expect(await page.evaluate(`S._askN`)).toBe(0);
  });

  test('a read that failed is asked for again, the stamp unchanged', async ({ page }) => {
    const { tick } = await boot(page, 'admin', () => ({ status: 200, body: rail() }));
    await page.route(/\/rest\/v1\/referrals\b/, (r) => r.fulfill({ status: 500, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: '{"message":"no"}' }), { times: 6 });
    await tick();
    await page.unroute(/\/rest\/v1\/referrals\b/);
    expect(await tick()).toContain('referrals');
    expect(await page.evaluate(`S._refHeld.length`)).toBe(1);
    expect(await tick()).not.toContain('referrals');
  });

  test('a database without the function: every reader asks as before, and the function is asked for once', async ({ page }) => {
    const { tick } = await boot(page, 'admin', () => ABSENT);
    const first = await tick();
    expect(first).toContain('rpc/staff_rail_counts');
    for (const x of [...ROWS, ...COUNTS]) expect(first, x).toContain(x);
    expect(await page.evaluate(`[S._askN,S._mrcN,S._cbkN,S._tsmN]`)).toEqual([3, 1, 2, 1]);
    const second = await tick();
    expect(second).not.toContain('rpc/staff_rail_counts');
    for (const x of [...ROWS, ...COUNTS]) expect(second, x).toContain(x);
  });

  test('a section the answer leaves out keeps its own reader; a failed ask leaves them all', async ({ page }) => {
    let a: Answer = { status: 200, body: rail({ ask: undefined, testimonials: undefined }) };
    const { tick } = await boot(page, 'admin', () => a);
    await tick();
    const second = await tick();
    expect(second.filter((x) => [...ROWS, ...COUNTS].includes(x))).toEqual(['rpc/staff_ask_pending', 'rpc/staff_testimonials']);
    a = { status: 500, body: { code: 'XX000', message: 'no' } };
    const third = await tick();
    for (const x of COUNTS) expect(third, x).toContain(x);
    expect(await page.evaluate(`!!S._railGone`)).toBe(false);
  });

  test('a front-desk account reads only its own sections, whatever the answer holds; the first-names-only desk never asks', async ({ page }) => {
    const { tick } = await boot(page, 'frontdesk', () => ({ status: 200, body: rail() }));
    const got = await tick();
    expect(got).toContain('rpc/staff_rail_counts');
    for (const x of ['referrals', 'hub_chat', 'ride_distances', 'rpc/staff_testimonials', 'site_messages', 'ambassadors']) expect(got, x).not.toContain(x);
    expect(await page.evaluate(`[S._caWaitN,S._askN,S._refHeld,S._vendorPN].map(x=>x==null)`)).toEqual([true, true, true, true]);
    await page.evaluate(`S._piiMin=true`);
    expect(await tick()).not.toContain('rpc/staff_rail_counts');
  });

  test('it travels as a read, so the view-only Owner may ask', async ({ page }) => {
    const { tick } = await boot(page, 'owner', () => ({ status: 200, body: rail() }));
    expect(await page.evaluate(`_READ_RPC.has('staff_rail_counts')`)).toBe(true);
    expect(await tick()).toContain('rpc/staff_rail_counts');
    expect(await page.evaluate(`S._askN`)).toBe(3);
  });
});
