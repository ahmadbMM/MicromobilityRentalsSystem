import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Access hours (the user, 2026-12-13; migration 20261213250000): an admin gives a non-admin account a weekly schedule in
// KSA time, for the whole account, for sections of their own and for some actions (check-in, on the house, refunds,
// exports, undo). No days = open all the time. Outside them the account sees a locked page with its hours; inside them it
// is told its hours once on entering. The database refuses the same (is_staff, _staff_mod, _staff_cap, staff_checkin,
// staff_set_house); here the page follows it.

const ME = '11111111-1111-1111-1111-111111111111';
const DESK = '22222222-2222-2222-2222-222222222222';
const team = [
  { user_id: ME, email: 'owner@example.com', role: 'admin', modules_view: null, modules_edit: null, is_me: true },
  { user_id: DESK, email: 'desk@example.com', role: 'frontdesk', modules_view: null, modules_edit: null, is_me: false },
];
async function boot(page: Page, x: Record<string, unknown> = {}) {
  await stubSupabase(page, { 'rpc:staff_operator_list': [], 'rpc:staff_team_list': team, 'rpc:staff_team_access_hours': [], ...x });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
}
// a schedule shut right now: one hour on the day three days from today (KSA)
const SHUT = `(()=>{const d=(new Date(Date.now()+3*3600e3).getUTCDay()+3)%7;return{all:{[d]:[['10:00','11:00']]}};})()`;
async function signedIn(page: Page, hours: string) {
  await page.evaluate(`setStaffRole('frontdesk');S._staffAuthed=true;S._axhHi=null;_accessSet({role:'frontdesk',access_hours:${hours}},'u-desk')`);
}

test.describe('@staff:team access hours', () => {
  test('the clock: a range, a range past midnight, no days, an action without hours of its own', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(`(()=>{const w={3:[['18:30','23:30']],6:[['22:00','02:00']]};const at=s=>new Date(s);return[
      _axhWinOpen(w,at('2026-12-16T16:00:00Z')),  // Wed 19:00 KSA
      _axhWinOpen(w,at('2026-12-16T21:00:00Z')),  // Thu 00:00
      _axhWinOpen(w,at('2026-12-19T22:30:00Z')),  // Sun 01:30, Saturday night's range
      _axhWinOpen(w,at('2026-12-20T00:00:00Z')),  // Sun 03:00
      _axhWinOpen({},at('2026-12-20T00:00:00Z')),
      _axhOpenIn({all:w},'act','refund',at('2026-12-20T00:00:00Z')),
      _axhOpenIn({all:w},'sec','queue',at('2026-12-20T00:00:00Z')),
      _axhAnyIn({all:w,sec:{cashier:{0:[['02:00','04:00']]}}},at('2026-12-20T00:00:00Z')),
    ];})()`);
    expect(r).toEqual([true, false, true, false, true, true, false, true]);
    expect(await page.evaluate(`_axhWinText({3:[['18:30','23:30']],6:[['18:30','23:30']],5:[['16:00','20:00']]})`)).toBe('Wed, Sat 18:30–23:30 · Fri 16:00–20:00');
  });

  test('outside the hours: a locked page with the hours and Sign out; inside them the hours are said once', async ({ page }) => {
    await boot(page);
    await signedIn(page, SHUT);
    const lock = page.locator('#axh-lock');
    await expect(lock).toBeVisible();
    await expect(lock).toContainText('Outside your access hours');
    await expect(lock).toContainText('10:00–11:00');
    await expect(lock.getByRole('button', { name: 'Sign out' })).toBeVisible();
    // the lock covers the whole screen (a stray line in styles.css once dropped its rule and left it below the app)
    expect(await lock.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
    // the same account with hours open now: no lock, the hours said in a pop-up
    await page.evaluate(`S._axhHi=null;_accessSet({role:'frontdesk',access_hours:{all:{0:[['00:00','00:00']].slice(1)},sec:{cashier:${SHUT}.all}}},'u-desk2')`);
    await expect(lock).toBeHidden();
    const hi = page.locator('#axh-hello');
    await expect(hi).toContainText('Your access hours');
    await expect(hi).toContainText('Whole account');
    await expect(hi).toContainText('Open all the time');
    await expect(hi).toContainText('Sales');
    await hi.getByRole('button', { name: 'OK' }).click();
    await expect(hi.locator('.confirm-box')).toHaveCount(0);
    // an admin is never limited
    await page.evaluate(`setStaffRole('admin');_accessSet({role:'admin',access_hours:${SHUT}},'u-admin');`);
    await expect(lock).toBeHidden();
  });

  test('a section and an action with their own hours: closed alone, the rest open; check-in says when it opens', async ({ page }) => {
    await boot(page);
    const shut = `${SHUT}.all`;
    await signedIn(page, `{sec:{cashier:${shut}},act:{refund:${shut},checkin:${shut}}}`);
    await expect(page.locator('#axh-lock')).toBeHidden();
    expect(await page.evaluate(`[_deskTabOk('queue'),_deskTabOk('cashier'),_can('refund'),_can('export')]`)).toEqual([true, false, false, false]); // export: the desk preset's own off
    const r = await page.evaluate(`_rpcOp('staff_checkin',{p_booking_id:'x'}).then(r=>_errMessage(r.error))`);
    expect(r).toMatch(/^Check-in is open only at these times \(KSA\): \w{3} 10:00–11:00$/);
  });

  test('Team: an admin sets an account\'s hours, a section of its own and an action; Open all the time clears them', async ({ page }) => {
    await boot(page);
    const calls: unknown[] = [];
    await page.route('**/rest/v1/rpc/staff_set_access_hours*', async (route) => {
      calls.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: 'true' });
    });
    await page.evaluate(`setStaffTab('team')`);
    const card = page.locator(`#tab-team .tm-acct[data-acct="${DESK}"]`);
    await card.locator('.tmx-fold').click(); // the row unfolds to its card (Team round A, 2026-12-18)
    await expect(card.locator('.axh-row')).toContainText('Open all the time');
    await expect(page.locator(`#tab-team .tm-acct[data-acct="${ME}"] .axh-row`)).toHaveCount(0); // admins are never limited
    await card.getByRole('button', { name: 'Set hours' }).click();
    const ed = page.locator('#axh-modal .axh-ed');
    await expect(ed).toBeVisible();
    // Wednesday and Saturday 18:30 - 23:30
    await page.locator('#axh-all-all-3-on').check();
    await page.locator('#axh-all-all-3-f').fill('18:30');
    await page.locator('#axh-all-all-3-t').fill('23:30');
    await page.locator('#axh-all-all-6-on').check();
    await ed.locator('.axh-week[data-g="all"]').getByRole('button', { name: 'Copy the first day\'s times' }).click();
    await expect(page.locator('#axh-all-all-6-f')).toHaveValue('18:30');
    // Sales with its own hours: Friday 16:00 - 20:00; Refunds with none of its own (left)
    await ed.locator('[data-own="sec:cashier"] select').selectOption('own');
    await page.locator('#axh-sec-cashier-5-on').check();
    await page.locator('#axh-sec-cashier-5-f').fill('16:00');
    await page.locator('#axh-sec-cashier-5-t').fill('20:00');
    // Bookings set to its own hours with no day ticked is not sent (full review 2026-12-22, app51-1): the database
    // reads an empty own week as open at all hours, past the account's own
    await ed.locator('[data-own="sec:queue"] select').selectOption('own');
    // a range with the same start and end is refused
    await ed.locator('[data-own="act:refund"] select').selectOption('own');
    await page.locator('#axh-act-refund-1-on').check();
    await page.locator('#axh-act-refund-1-f').fill('09:00');
    await page.locator('#axh-act-refund-1-t').fill('09:00');
    await ed.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('#axh-err')).toContainText('Give a start and an end that differ');
    expect(calls).toHaveLength(0);
    await page.locator('#axh-act-refund-1-t').fill('12:00');
    await ed.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toEqual({ p_user: DESK, p_hours: {
      all: { 3: [['18:30', '23:30']], 6: [['18:30', '23:30']] },
      sec: { cashier: { 5: [['16:00', '20:00']] } },
      act: { refund: { 1: [['09:00', '12:00']] } },
    } });
    await expect(card.locator('.axh-row')).toContainText('Wed, Sat 18:30–23:30 · 2 with own hours');
    // Open all the time sends null
    await card.getByRole('button', { name: 'Set hours' }).click();
    await ed.getByRole('button', { name: 'Open all the time' }).click();
    await ed.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => calls.length).toBe(2);
    expect(calls[1]).toEqual({ p_user: DESK, p_hours: null });
    await expect(card.locator('.axh-row')).toContainText('Open all the time');
  });
});
