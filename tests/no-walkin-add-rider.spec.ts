import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The owner, 2026-10-07: "remove the walk in button from triathlon pool session saturday social ride and run for her,
// and remove add rider from petromin and jcc sessions". On those rides the roster's button is gone (and the phone's
// walk-in button), and neither dialog offers them in its ride list; the other rides keep both. The owner, 2026-12-13: the
// Saturday ride's Walk-in is back for an admin, and opens the ride's own walk-in (tests/sr3k-walk.spec.ts); the general
// dialog still never lists it.

const NIGHT = '2099-05-01', SAT = '2099-05-02', RUN = '2099-05-03-rh', POOL = '2099-05-04-sw', PW = '2099-05-06-pw', EV = '2099-05-07-ev';
const slots = '{"_time":"19:00 - 21:00"}';
const comm = (id: string, date: string, kind: string, x: Record<string, unknown> = {}) => ({ id, day: 'Saturday', session_date: date, capacity: 20, spots: 20, status: 'open', created_at: 2, event_kind: 'community', ride_kind: kind, needs_approval: false, bike_slots: slots, ...x });
const sessions = [
  { id: NIGHT, day: 'Friday', session_date: NIGHT, capacity: 12, status: 'open', created_at: 1, bike_slots: slots },
  comm(SAT, SAT, 'saturday', { needs_approval: true }), comm(RUN, '2099-05-03', 'runher'), comm(POOL, '2099-05-04', 'swim'),
  comm(PW, '2099-05-06', 'petromin', { paid_ride: true }), comm(EV, '2099-05-07', 'event', { title: 'Class' }),
];

async function boot(page: Page) {
  await stubSupabase(page, { sessions, customers: [{ id: 'c1', name: 'Amal Member', created_at: '2026-01-01T00:00:00Z' }], bikes: [], queue_entries: [], tags: [], customer_tags: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
}
const show = (page: Page, sid: string) => page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession=${JSON.stringify(sid)};renderStaffQueue()`);
// Since staff round s10 the Bookings header keeps Walk-in in sight and Add group / Add rider as tiles in More actions
// (_shTools 'sh:queue'): how many of a name the header and its menu offer.
const headN = (page: Page, name: string) => page.evaluate(`(()=>{const n=${JSON.stringify(name)},o=(S._shMenus||{})['sh:queue']||{},tp=document.createElement('template');tp.innerHTML=(o.pri||'')+(o.vis||'')+(o.grp||[]).map(g=>g[1]||'').join('');return[...tp.content.querySelectorAll('button')].filter(b=>(b.textContent||'').includes(n)).length;})()`) as Promise<number>;

test('Walk-in: not on the pool session or Run for Her (a Saturday ride its own); Add rider: not on Petromin or a circuit night', async ({ page }, info) => {
  await boot(page);
  for (const [sid, walkin, addRider] of [[NIGHT, 1, 0], [SAT, 1, 1], [RUN, 0, 1], [POOL, 0, 1], [PW, 1, 0], [EV, 1, 1]] as [string, number, number][]) {
    await show(page, sid);
    await expect.poll(() => headN(page, 'Walk-in'), sid).toBe(walkin);
    await expect.poll(() => headN(page, 'Add rider'), sid).toBe(addRider);
    if (info.project.name === 'mobile') await expect(page.locator('#tab-queue .walkin-fab'), sid).toHaveCount(walkin);
  }
  // all sessions: both buttons, and each dialog lists only the rides it may add to
  await show(page, 'all');
  await expect.poll(() => headN(page, 'Walk-in')).toBe(1);
  await expect.poll(() => headN(page, 'Add rider')).toBe(1);
  await page.evaluate(`showWalkinModal()`);
  const wi = await page.locator('#wi-sess option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  expect(wi.sort()).toEqual([NIGHT, PW, EV].sort());
  await page.evaluate(`document.getElementById('walkin-modal').style.display='none'`);
  await page.evaluate(`showCommAddModal()`);
  const ca = await page.locator('#ca-sess option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  expect(ca.sort()).toEqual([SAT, RUN, POOL, EV].sort());
});
