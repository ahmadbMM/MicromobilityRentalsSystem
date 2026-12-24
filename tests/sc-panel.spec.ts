import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The check-in drawer, scanning and check-in round (2026-12-22, package "panel"). Invented riders only; the session is
// dated today in KSA.
//  F05 the primary button says what it will do; C01 the amber "not yet collected" line while Paid is the untouched default;
//  F06 a real close keeps a draft, a backdrop tap with changes asks first; F07 the collection area waits for Confirm;
//  F11 Confirm is never greyed out for the bike; F12 a refused deposit keeps the drawer with the reason; C02 marks with +N
//  and Confirm above the fold on a 360x640 phone; C03 the Saturday drawer's #number, More and "all with a group";
//  C09 Other actions; C11 the return sheet's focus and order; C13 group names and arrow keys on Status.

const DAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const S1 = 'sc-s1', SAT = 'sc-sat';
const sess = { id: S1, session_date: DAY, day: 'Tuesday', status: 'open', capacity: 20, created_at: 1 };
const sat = { id: SAT, session_date: DAY, day: 'Saturday', status: 'open', capacity: 30, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, paid_ride: false, spots: 30,
  bike_slots: '{"_time":"05:45 - 06:15"}', title: 'Saturday Social Ride' };
const bikes = [
  { id: 'b1', name: 'Road 001', bike_number: 1, type: 'Road', size: 'M', status: 'available', colors: [], color_names: [] },
  { id: 'b2', name: 'Road 002', bike_number: 2, type: 'Road', size: 'M', status: 'in-use', colors: [], color_names: [] },
];
const e = (id: string, x: Record<string, unknown> = {}) => ({
  id, session_id: S1, session_day: 'Tuesday', session_date: DAY, queue_num: 1, name: 'Rider ' + id.toUpperCase(),
  phone: '0550000001', type_preference: 'Road', size: 'M', height: 176, status: 'waiting', paid: false,
  price: 75, registered_at: `${DAY}T05:00:00Z`, ...x });

async function boot(page: Page, fx: Record<string, unknown>, sid = S1) {
  await stubSupabase(page, { sessions: [sess, sat], bikes, ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0');
  await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${sid}';renderStaffQueue()`);
  await page.waitForTimeout(200);
}
function rpcCalls(page: Page, name: string) {
  const out: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.url().includes('/rest/v1/rpc/' + name)) { try { out.push(r.postDataJSON()); } catch { out.push({}); } } });
  return out;
}
const modal = (page: Page) => page.locator('#checkin-modal');
const confirmBtn = (page: Page) => page.locator('#checkin-modal #ci-confirm');

test.describe('@staff:checkin sc panel', () => {
  test('F05 + C01: the button follows the outcome and the payment; an untouched Paid on an unpaid rider says not yet collected', async ({ page }) => {
    await boot(page, { queue_entries: [e('a'), e('p', { queue_num: 2, paid: true, pay_method: 'card' })] });
    await page.evaluate(`showCheckinModal('a')`);
    await expect(confirmBtn(page)).toHaveText('Check in · Paid');
    await expect(modal(page).locator('.ci-notcol')).toHaveText('Not yet collected: pick how they paid');
    // the payment group has a name for a screen reader (C13)
    await expect(modal(page).getByRole('group', { name: 'Payment' })).toBeVisible();
    await modal(page).getByRole('button', { name: 'Pending', exact: true }).click();
    await expect(confirmBtn(page)).toHaveText('Check in · Pending SAR 75');
    await expect(modal(page).locator('.ci-notcol')).toHaveCount(0);
    await modal(page).getByRole('button', { name: /^Paid$/ }).click();
    await expect(confirmBtn(page)).toHaveText('Check in · Paid');
    await expect(modal(page).locator('.ci-notcol')).toHaveCount(0); // tapped: the desk answered
    await modal(page).getByRole('button', { name: 'On the house' }).click();
    await expect(confirmBtn(page)).toHaveText('Check in · On the house');
    // the outcomes under More details
    await modal(page).locator('#ci-more-btn').click();
    await modal(page).locator('#ci-out-waiting').click();
    await expect(confirmBtn(page)).toHaveText('Save for later');
    await modal(page).locator('#ci-out-noshow').click();
    await expect(confirmBtn(page)).toHaveText('Mark no-show');
    await modal(page).locator('#ci-out-cancel').click();
    await expect(confirmBtn(page)).toHaveText('Cancel booking…');
    // C13: Status is one tab stop, the arrows move and pick
    await expect(modal(page).locator('#ci-out-cancel')).toHaveAttribute('tabindex', '0');
    await expect(modal(page).locator('#ci-out-checkin')).toHaveAttribute('tabindex', '-1');
    await modal(page).locator('#ci-out-cancel').focus();
    await page.keyboard.press('ArrowRight');
    await expect(modal(page).locator('#ci-out-checkin')).toHaveAttribute('aria-checked', 'true');
    await expect(modal(page).locator('#ci-out-checkin')).toBeFocused();
    await page.keyboard.press('End');
    await expect(modal(page).locator('#ci-out-cancel')).toHaveAttribute('aria-checked', 'true');
    // C09: Other actions over To staff list and Add a booking; the bike picker's link says Change bike
    await expect(modal(page).locator('#ci-oth-h')).toHaveText('Other actions');
    await expect(modal(page).getByRole('group', { name: 'Other actions' }).locator('#ci-add-booking')).toBeVisible();
    await expect(modal(page).locator('.bkm-alink')).toHaveText('Change bike…');
    // a paid rider: no amber line
    await page.evaluate(`closeCheckinModal();showCheckinModal('p')`);
    await expect(confirmBtn(page)).toHaveText('Check in · Paid');
    await expect(modal(page).locator('.ci-notcol')).toHaveCount(0);
  });

  test('F06: Close keeps what changed; a backdrop tap with changes asks first; Escape keeps and closes', async ({ page }) => {
    await boot(page, { queue_entries: [e('a')] });
    await page.evaluate(`showCheckinModal('a')`);
    // nothing changed: the backdrop closes at once, no question
    await page.mouse.click(5, 5);
    await expect(modal(page).locator('.modal-box')).toHaveCount(0);
    await expect(page.locator('#confirm-modal')).not.toContainText('Close this check-in?');
    // a change, then Close: kept
    await page.evaluate(`showCheckinModal('a')`);
    await modal(page).getByRole('button', { name: 'Hybrid', exact: true }).click();
    await modal(page).locator('#ci-close').click();
    await expect(modal(page).locator('.modal-box')).toHaveCount(0);
    await page.evaluate(`showCheckinModal('a')`);
    await expect(modal(page).getByRole('button', { name: 'Hybrid', exact: true })).toHaveAttribute('aria-pressed', 'true');
    // another change, a tap on the backdrop: asked, centred; Keep open leaves the drawer as it was
    await modal(page).getByRole('button', { name: 'Pending', exact: true }).click();
    await page.mouse.click(5, 5);
    const ask = page.locator('#confirm-modal');
    await expect(ask).toContainText('Close this check-in?');
    await ask.getByRole('button', { name: 'Keep open' }).click();
    await expect(modal(page).getByRole('button', { name: 'Pending', exact: true })).toHaveAttribute('aria-pressed', 'true');
    // Escape: kept, no question
    await page.keyboard.press('Escape');
    await expect(modal(page).locator('.modal-box')).toHaveCount(0);
    await page.evaluate(`showCheckinModal('a')`);
    await expect(modal(page).getByRole('button', { name: 'Pending', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(modal(page).getByRole('button', { name: 'Hybrid', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('F07: the collection area waits for Confirm, and is written once the check-in has landed', async ({ page }) => {
    await boot(page, { queue_entries: [e('k', { type_preference: 'Kids', height: 130, size: 'S' })], 'rpc:staff_collect_set': { ok: true, collect_area: 'road' } });
    const area = rpcCalls(page, 'staff_collect_set'), ci = rpcCalls(page, 'staff_checkin');
    await page.evaluate(`showCheckinModal('k')`);
    const field = page.getByRole('radiogroup', { name: 'Collection area' });
    await field.getByRole('radio', { name: 'Road area' }).click();
    await expect(field.getByRole('radio', { name: 'Road area' })).toHaveAttribute('aria-checked', 'true');
    await page.waitForTimeout(300);
    expect(area.length).toBe(0); // nothing written on the tap
    // closed: kept as a draft, still nothing written
    await modal(page).locator('#ci-close').click();
    await page.waitForTimeout(200);
    expect(area.length).toBe(0);
    await page.evaluate(`showCheckinModal('k')`);
    await expect(field.getByRole('radio', { name: 'Road area' })).toHaveAttribute('aria-checked', 'true');
    await confirmBtn(page).click();
    await expect.poll(() => area.length).toBe(1);
    expect(ci.length).toBe(1);
    expect(area[0]).toMatchObject({ p_id: 'k', p_area: 'road' });
  });

  test('F11: Confirm is never greyed out for the bike; a bike that is out is said on the tap, a lookup is waited for', async ({ page }) => {
    await boot(page, { queue_entries: [e('a')] });
    const ci = rpcCalls(page, 'staff_checkin');
    await page.evaluate(`showCheckinModal('a')`);
    const bike = modal(page).locator('#ci-bike');
    await bike.fill('2'); // the in-use one, still in its debounce
    await expect(confirmBtn(page)).toBeEnabled();
    await confirmBtn(page).click();
    await expect(modal(page).locator('#ci-error')).toContainText(/With/);
    expect(ci.length).toBe(0);
    await expect(confirmBtn(page)).toBeEnabled();
    // a free bike typed and confirmed straight away: the tap waits for the lookup and hands that bike over
    await bike.fill('1');
    await confirmBtn(page).click();
    await expect.poll(() => ci.length).toBe(1);
    expect(ci[0]).toMatchObject({ p_booking_id: 'a', p_bike_id: 'b1' });
  });

  test('F12: a refused deposit keeps the drawer, checked in, with the reason and Try again', async ({ page }) => {
    const ENTRY = e('d', { type_preference: 'Road Carbon', price: 120 });
    await boot(page, { queue_entries: [ENTRY], staff_options: [{ key: 'biz', items: { deposits: { 'Road Carbon': 500 } } }], deposits: [] });
    let fails = 1;
    const posts: unknown[] = [];
    await page.route(/\/rest\/v1\/deposits/, async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      posts.push(route.request().postDataJSON());
      if (fails-- > 0) return route.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ code: '42501', message: 'permission denied for table deposits' }) });
      return route.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify([{ id: 'dep1', booking_id: 'd', amount: 500, method: 'cash', ref: '', taken_at: new Date().toISOString(), returned_at: null, kept_amount: 0, kept_reason: '' }]) });
    });
    await page.evaluate(`showCheckinModal('d')`);
    await modal(page).locator('.ci-dep [data-dep-m="cash"]').click();
    await confirmBtn(page).click();
    const fail = modal(page).locator('#ci-dep-fail');
    await expect(fail).toContainText('Checked in, but the deposit (SAR 500 · Cash) was not recorded');
    await expect(page.locator('.err-bar')).toHaveCount(0); // said in the drawer, not on a bar
    await modal(page).locator('#ci-dep-retry').click();
    await expect.poll(() => posts.length).toBe(2);
    await expect(modal(page).locator('.modal-box')).toHaveCount(0);
  });

  test('F12: a deposit refused after the drawer was closed is said on the bar; one that already landed is not a refusal', async ({ page }) => {
    const ENTRY = e('d', { type_preference: 'Road Carbon', price: 120 });
    await boot(page, { queue_entries: [ENTRY], staff_options: [{ key: 'biz', items: { deposits: { 'Road Carbon': 500 } } }], deposits: [] });
    const H = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    const HELD = { id: 'dep1', booking_id: 'd', amount: 500, method: 'cash', ref: '', taken_at: new Date().toISOString(), returned_at: null, kept_amount: 0, kept_reason: '' };
    let posts = 0, dup = false;
    await page.route(/\/rest\/v1\/deposits/, async (route) => {
      const rq = route.request();
      if (rq.method() === 'GET' && dup && /booking_id=eq\.d/.test(rq.url())) return route.fulfill({ status: 200, headers: H, body: JSON.stringify([HELD]) });
      if (rq.method() !== 'POST') return route.fallback();
      posts++;
      if (dup) return route.fulfill({ status: 409, headers: H, body: JSON.stringify({ code: '23505', message: 'duplicate key value violates unique constraint "deposits_one_held"' }) });
      await page.evaluate(`closeCheckinModal()`); // the drawer is closed while the write is out
      return route.fulfill({ status: 403, headers: H, body: JSON.stringify({ code: '42501', message: 'permission denied for table deposits' }) });
    });
    await page.evaluate(`showCheckinModal('d')`);
    await modal(page).locator('.ci-dep [data-dep-m="cash"]').click();
    await confirmBtn(page).click();
    await expect.poll(() => posts).toBe(1);
    await expect(page.locator('#err-bar-el')).toBeVisible(); // nowhere else to say it: the bar, with its retry
    expect(await page.evaluate(`S._ciDepFail`)).toBeNull();
    // the retry answers "already held" (the first answer was lost): the ledger's row stands, no refusal
    dup = true;
    expect(await page.evaluate(`_depTake(_qGet('d'),null,{amt:500,m:'cash',ref:''},()=>{})`)).toBe(true);
    expect(await page.evaluate(`(S._deps||[]).some(x=>x.id==='dep1')`)).toBe(true);
  });

  test('C02: four marks fold behind +N; on a 360x640 phone Confirm stays in view with the Bike field focused', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await boot(page, { queue_entries: [e('a')] });
    await page.evaluate(`window._blkChip=()=>' <span class="blk-mk">B</span>';window._snChip=()=>' <span class="sn-mk">S</span>';window.noShowFlag=()=>' <span class="ns-mk">N</span>';window.lateFlag=()=>' <span class="lt-mk">L</span>';showCheckinModal('a')`);
    const chips = modal(page).locator('.ci-chips');
    await expect(chips.locator('.blk-mk')).toBeVisible(); // the blacklist mark leads
    await expect(chips.locator('.lt-mk')).toHaveCount(0);
    await expect(chips.locator('#ci-chips-more')).toHaveText('+2');
    await chips.locator('#ci-chips-more').click();
    await expect(chips.locator('.lt-mk')).toBeVisible();
    await expect(chips).toBeFocused();
    // the Bike field sits right under the title and height, above the payment
    const order = await page.evaluate(`(()=>{const b=document.getElementById('ci-bike'),p=document.getElementById('ci-money');return !!(b&&p&&(b.compareDocumentPosition(p)&Node.DOCUMENT_POSITION_FOLLOWING));})()`);
    expect(order).toBe(true);
    await modal(page).locator('#ci-bike').focus();
    const box = await confirmBtn(page).boundingBox();
    expect(box && box.y + box.height <= 640).toBe(true);
  });

  test('C03: the Saturday drawer has the #number, a More with No-show and Cancel, and Check in all with a group', async ({ page }) => {
    const r = (id: string, n: number, x: Record<string, unknown> = {}) => e(id, { session_id: SAT, session_day: 'Saturday', queue_num: n, price: 0, approval: 'approved', group_id: 'gsat', customer_id: 'c-' + id, ...x });
    await boot(page, { queue_entries: [r('s1', 4, { ride_group: 'beg' }), r('s2', 5, { ride_group: 'int' }), r('s3', 6)] }, SAT);
    const ci = rpcCalls(page, 'staff_checkin');
    await page.evaluate(`showCheckinModal('s3')`);
    const box = modal(page).locator('.ci-sat');
    await expect(box.locator('#dlgt-checkin bdi[dir="ltr"]')).toHaveText('#6');
    await expect(box.locator('#ci-close')).toHaveText('Close');
    await expect(box.locator('#ci-cancel')).toHaveCount(0);
    await expect(box.locator('#ci-sat-noshow')).toHaveCount(0);
    await box.locator('#ci-more-btn').click();
    await expect(box.locator('#ci-sat-noshow')).toHaveText('Mark no-show');
    await expect(box.locator('#ci-sat-cancel')).toHaveText('Cancel booking…');
    await expect(box.locator('#ci-allrg')).toHaveText('Check in all with a group (2)');
    await box.locator('#ci-allrg').click();
    await expect.poll(() => ci.length).toBe(2);
    expect(ci.map((x) => x.p_booking_id).sort()).toEqual(['s1', 's2']);
    await expect(box).toBeVisible(); // the rider open has no group yet: the drawer stays on them
  });

  test('C11: the return payment sheet puts how they paid first and focuses Mark paid', async ({ page }) => {
    await boot(page, { queue_entries: [e('r', { status: 'active', checked_in_at: `${DAY}T05:30:00Z` })] });
    await page.evaluate(`showReturnPayModal('r')`);
    const box = page.locator('#return-pay-modal');
    await expect(box.locator('#rp-paid')).toBeFocused();
    const order = await page.evaluate(`[...document.querySelectorAll('#return-pay-modal .dk-col10 > *')].map(x=>x.id||x.className)`) as string[];
    expect(order[0]).toContain('pm-how');
    expect(order[1]).toBe('rp-paid');
    expect(order[2]).toBe('rp-pend');
  });
});
