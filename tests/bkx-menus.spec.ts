import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// The Bookings menus after the 2026-12-08 round (the owner's picks 10, 11, 13 and 23):
//  - a booking's ⋯ menu shows only the tiles that apply to the rider's state (RS_ITEM's states), in the table's order,
//    and its list is made when it is opened or read, not on every roster paint;
//  - the header's More actions is a centred pop-up of grouped tiles, without the Reset customer password tool (it is
//    in Team now, the same roles) and without a second density switch;
//  - "Cancel" only cancels a booking: a button that leaves a Bookings dialog says Close; the bulk bar's buttons say
//    the action then the count;
//  - the Bike column shows only when a rider on show holds a bike, and there is no hidden placeholder column.
// All Supabase traffic is stubbed.

const LIVE = '2099-03-01';
const sess = { id: LIVE, day: 'Sunday', session_date: LIVE, status: 'open', capacity: 20, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":20}' };
// one account a rider: riders of one account are a party
const cust = (id: string) => ({ id: 'c-' + id, name: 'Rider ' + id, email: id + '@example.test', phone: '0550000001', created_at: '2026-01-01T00:00:00Z' });
const row = (id: string, n: number, status: string, extra: Record<string, unknown> = {}) => ({
  id, session_id: LIVE, session_day: 'Sunday', session_date: LIVE, queue_num: n, name: 'Rider ' + id,
  phone: '0550000000', customer_id: 'c-' + id, type_preference: 'Road', status, paid: false,
  price: 75, size: 'M', registered_at: '2099-01-01T10:00:00Z', ...extra,
});
const rows = () => [
  row('w', 1, 'waiting'), row('l', 2, 'waitlist'), row('a', 3, 'active', { checked_in_at: '2099-03-01T18:00:00Z' }),
  row('d', 4, 'done'), row('n', 5, 'noshow'), row('c', 6, 'cancelled'),
];

async function roster(page: Page, fx: Fixtures = {}) {
  await stubSupabase(page, { sessions: [sess], queue_entries: rows(), bikes: [], customers: ['w', 'l', 'a', 'd', 'n', 'c', 'p1', 'p2', 'own'].map(cust), tags: [], customer_tags: [], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('queue');S.sfSession=${JSON.stringify(LIVE)};S.sfStatus='all';renderStaffQueue()`);
  await expect(page.locator('#q-results [aria-haspopup="menu"]').first()).toBeVisible();
}
const fns = (page: Page, id: string) => page.evaluate(`(S._rowMenus[${JSON.stringify(id)}]||[]).map(i=>String(i.run).split('(')[0])`) as Promise<string[]>;

// a row the roster folds away (completed, no-show, cancelled): the builder's list, in the order the menu puts it
const built = (page: Page, id: string) => page.evaluate(`_rsOrder(_entryMenu(getQueue().find(x=>x.id===${JSON.stringify(id)}))).map(i=>String(i.run).split('(')[0])`) as Promise<string[]>;

test.describe('@staff:bookings bkx the ⋯ menu by state', () => {
  test('each state gets its own tiles, in the table\'s order', async ({ page }) => {
    await roster(page);
    const w = await fns(page, 'w');
    // waiting: what the desk does to a rider not in yet, the most used first under each heading. A rider on the premises
    // keeps the check-in state (Late, Needs size swap), the emergency contact, Record incident, Record found item and Ride
    // lead, as before the round; Invite is on every booking whatever its status (session-invite)
    expect(w).toEqual(['confirmNoShow', 'showRescheduleEdit', '_n6cStOpen', '_reserveFromMenu', 'staffToWaitlist', '_toggleToReserve',
      'showBookingEditModal', '_bdxOpen', '_deskNoteEdit', '_qclCall', '_lkAssignOpen', '_scOpen', '_dntStOpen', '_tcOpen', 'showEditQNumModal', 'showWNumModal',
      'showEditCustomerModal', '_runEmShow', '_incOpen', '_lnfOpen', '_bkaOpen', '_ivtOpen', '_leadToggle', '_partyJoin', 'staffCancelEntry']);
    expect(w.length).toBeLessThan(26); // it was 26
    for (const no of ['doUndoCheckin', 'openModal', '_partyLeave', 'confirmRemove', 'staffFromWaitlist', 'showCashierModal']) expect(w).not.toContain(no);

    const l = await fns(page, 'l');
    expect(l).toContain('staffFromWaitlist');
    for (const no of ['staffToWaitlist', '_toggleToReserve', '_qclCall', 'doUndoCheckin']) expect(l).not.toContain(no);

    const a = await fns(page, 'a');
    expect(a.slice(0, 3)).toEqual(['showRescheduleEdit', 'openModal', '_ackFitOpen']);
    for (const yes of ['doUndoCheckin', 'showCashierModal', 'showBookingEditModal', '_deskNoteEdit', '_runEmShow', '_incOpen', '_lnfOpen', '_ivtOpen', 'staffCancelEntry']) expect(a).toContain(yes);
    for (const no of ['confirmNoShow', '_reserveFromMenu', '_releaseReserved', '_toggleToReserve', 'staffToWaitlist', 'staffFromWaitlist', '_qclCall', 'showEditQNumModal', 'confirmRemove']) expect(a).not.toContain(no);

    const d = await built(page, 'd');
    for (const yes of ['_lkAssignOpen', '_scOpen', '_tcOpen', 'showEditCustomerModal', '_runEmShow', '_incOpen', '_lnfOpen', '_bkaOpen', '_ivtOpen', 'confirmRemove']) expect(d).toContain(yes);
    for (const no of ['confirmNoShow', 'showRescheduleEdit', '_reserveFromMenu', '_toggleToReserve', 'staffToWaitlist', 'openModal', 'doUndoCheckin', 'showBookingEditModal', '_deskNoteEdit', 'showCashierModal', '_partyJoin', 'staffCancelEntry']) expect(d).not.toContain(no);

    for (const id of ['n', 'c']) {
      const x = await built(page, id);
      // Booking details is on every booking whatever its state (2026-12-30)
      expect(x).toEqual(['_bdxOpen', '_scOpen', '_tcOpen', 'showEditCustomerModal', '_bkaOpen', '_ivtOpen', 'confirmRemove']);
    }
  });

  test('party tiles: Leave only inside a party; Reserve only for a bike of ours', async ({ page }) => {
    await roster(page, { queue_entries: [row('p1', 1, 'waiting', { group_id: 'g1' }), row('p2', 2, 'waiting', { group_id: 'g1' }), row('own', 3, 'waiting', { type_preference: 'Own' })] });
    // a party is one folded row on a desk: ask the builder itself
    const of = (id: string) => page.evaluate(`_entryMenu(getQueue().find(x=>x.id===${JSON.stringify(id)})).map(i=>String(i.run).split('(')[0])`) as Promise<string[]>;
    expect(await of('p2')).toEqual(expect.arrayContaining(['_partyJoin', '_partyLeave']));
    const own = await of('own');
    expect(own).not.toContain('_partyLeave');
    expect(own).not.toContain('_reserveFromMenu');
    expect(own).not.toContain('_toggleToReserve');
  });

  test('the tiles a waiting rider sees are the list, under the headings, equal in size, in a centred pop-up', async ({ page }) => {
    await roster(page);
    await page.evaluate(`showRowMenu('w')`);
    const s = page.locator('.row-sheet.rmt-tiles');
    await expect(s).toBeVisible();
    await expect(s.locator('.rmt-grp-h')).toHaveText(['Status', 'Booking', 'Account', 'Party']);
    await expect(s.getByRole('group', { name: 'Status' }).getByRole('menuitem').first()).toHaveText('No-show');
    await expect(s.getByRole('group', { name: 'Booking' }).getByRole('menuitem').first()).toContainText('Edit');
    await expect(s.locator('.rmt-foot [role="menuitem"]')).toHaveText(['Cancel']);
    await expect(s.locator('[role="menuitem"]')).toHaveCount((await fns(page, 'w')).length);
    await expect(s.locator('.rmt-more')).toHaveCount(0); // no fold
    const sizes = await s.locator('.rmt-grid .rmt-tile').evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().width)))]);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    await s.evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished)));
    const box = (await s.boundingBox())!, vp = page.viewportSize()!;
    expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y + box.height / 2 - vp.height / 2)).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');
  });

  test('a roster paint builds no menu list: the list is made when the menu is read', async ({ page }) => {
    await roster(page);
    const lazy = await page.evaluate(`(()=>{renderStaffQueue();const d=Object.getOwnPropertyDescriptor(S._rowMenus,'w');const before=typeof d.get;const a=S._rowMenus.w,b=S._rowMenus.w;return{before,same:a===b,n:a.length};})()`) as { before: string; same: boolean; n: number };
    expect(lazy.before).toBe('function');
    expect(lazy.same).toBe(true);
    expect(lazy.n).toBeGreaterThan(5);
  });
});

test.describe('@staff:bookings bkx the header menu, labels and the Bike column', () => {
  test('More actions: grouped tiles in a centred pop-up, no password tool, no density switch', async ({ page }) => {
    await roster(page);
    const grp = await page.evaluate(`(S._shMenus['sh:queue'].grp||[]).map(g=>[g[0],g[1]])`) as [string, string][];
    expect(grp.map((g) => g[0])).toEqual(['shGrpSession', 'shGrpAdd', 'shGrpPeople', 'shGrpReports', 'shGrpYou']);
    expect(grp.map((g) => g[1]).join('')).not.toMatch(/toggleResetTool|setQueueDensity/);
    await page.evaluate(`_shOpen(null,'sh:queue')`);
    const s = page.locator('.row-sheet.rmt-tiles');
    await expect(s).toBeVisible();
    await expect(s.locator('.rmt-grp-h').first()).toBeVisible();
    await expect(s.getByRole('menuitem', { name: /Reset customer password|Comfortable|Compact/ })).toHaveCount(0);
    await s.evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished)));
    const box = (await s.boundingBox())!, vp = page.viewportSize()!;
    expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(`typeof toggleResetTool+typeof setQueueDensity`)).toBe('undefinedundefined');
  });

  test('Reset customer password is in Team for the roles that could use it, and for no one else', async ({ page }) => {
    await roster(page);
    await page.evaluate(`S.teamView='access';_tm().ops=_tm().ops||[];_tm().accts=_tm().accts||[];setStaffTab('team');renderTeam()`);
    await expect(page.locator('#tab-team #tm-pwd-tool #staff-reset-email')).toBeVisible();
    await expect(page.locator('#tab-team #tm-pwd-tool .form-title')).toHaveText('Reset customer password');
    expect(await page.evaluate(`setStaffRole('leader');_tmPwdToolHtml()`)).toBe('');
    expect(await page.evaluate(`setStaffRole('frontdesk');S._myEdit=['cashier'];_tmPwdToolHtml()`)).toBe('');
  });

  test('a Bookings dialog is left with Close; Cancel is the booking\'s', async ({ page }) => {
    await roster(page);
    await page.evaluate(`showWalkinModal()`);
    const w = page.locator('#walkin-modal');
    await expect(w.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
    await expect(w.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);
    await page.evaluate(`closeWalkinModal();showEditQNumModal('w')`);
    await expect(page.getByRole('button', { name: 'Close', exact: true }).filter({ visible: true }).first()).toBeVisible();
    await page.evaluate(`closeEditQNumModal()`);
    await page.evaluate(`setLang('ar')`);
    await expect.poll(() => page.evaluate(`document.documentElement.dir+' '+t('closeBtn')+' '+t('addWalkin')`)).toMatch(/^rtl إغلاق [^A-Za-z]/); // the staff strings are in
    await page.evaluate(`showWalkinModal()`);
    await expect(w.getByRole('button', { name: 'إغلاق', exact: true })).toBeVisible();
    await expect(w.getByRole('button', { name: 'إلغاء', exact: true })).toHaveCount(0);
  });

  test('the bulk bar says the action, then the count', async ({ page }) => {
    await roster(page);
    await page.evaluate(`S.sfSelected=['w','l','a'];renderStaffQueue()`);
    const bar = page.locator('#q-bulk');
    await expect(bar.locator('#bulk-checkin')).toHaveText('Check in 2');
    await expect(bar.locator('#bulk-paid')).toHaveText('Mark paid 3');
    await expect(bar.locator('#bulk-return')).toHaveText('Return bikes 1');
    await expect(bar.locator('#bulk-noshow')).toHaveText('No-show 1');
    await expect(bar.locator('#bulk-move')).toHaveText(/^Move \d$/);
    expect((await bar.locator('button').allTextContents()).join(' ')).not.toContain('('); // the buttons; the held line under them may say "(waitlist)" (the sc round)
  });

  test('the Bike column shows only when a rider on show holds a bike; no hidden placeholder column', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'the table is a desk layout');
    await roster(page);
    const heads = () => page.locator('.queue-table thead th').allTextContents().then((a) => a.map((x) => x.replace(/\s+/g, ' ').trim()));
    expect(await heads()).not.toContain('Bike');
    expect(await heads()).toContain('Bike type');
    await expect(page.locator('.queue-table .rq-none')).toHaveCount(0);
    const nTh = await page.locator('.queue-table thead th').count();
    expect(await page.locator('.queue-table tbody tr[data-id="w"] td').count()).toBe(nTh);
    const bike = { id: 'b1', name: 'Road M 001', type: 'Road', size: 'M', status: 'in-use', color: 'Black' };
    await page.evaluate(`(()=>{S.bikes=[${JSON.stringify(bike)}];const e=getQueue().find(x=>x.id==='a');e.assignedBikeId='b1';renderStaffQueue();})()`);
    await expect.poll(heads).toContain('Bike');
    expect(await page.locator('.queue-table tbody tr[data-id="w"] td').count()).toBe(await page.locator('.queue-table thead th').count());
  });
});
