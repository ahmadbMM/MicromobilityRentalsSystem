import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { stubSupabase, waitForSb, loadStaffHalf, unlockStaff, type Fixtures, type FailWrite } from './helpers/supabase';

// Fixes from the review of the auth and topbar code (2026-10-04): the day sheet's order, Back to login, the Google photo, a session
// without a name, a refused breakfast spot and the heard-from label.

const S1 = '2099-12-01';
const sessions = [{ id: S1, session_date: S1, day: 'Tuesday', status: 'open', capacity: 10, created_at: 1 }];

async function boot(page: Page, fixtures: Fixtures = {}, opts: { staff?: boolean; failWrite?: FailWrite } = {}) {
  if (opts.staff) await unlockStaff(page);
  await stubSupabase(page, { sessions, queue_entries: [], bikes: [], ...fixtures }, opts.failWrite);
  await page.goto('/');
  await waitForSb(page);
  await loadStaffHalf(page);
}

test('the day sheet orders rides by their start, not by the printed time', async ({ page }) => {
  await boot(page, {}, { staff: true });
  const out = await page.evaluate(`[
    _dsStart({bike_slots:JSON.stringify({_time:'13:00 - 15:00'})}),
    _dsStart({bike_slots:JSON.stringify({_time:'9:00 - 11:00'})}),
    _dsStart({}),
  ]`);
  expect(out).toEqual(['13:00', '09:00', '09:00']);
  expect((out as string[])[1].localeCompare((out as string[])[0])).toBeLessThan(0);
});

test('Back to login on the second reset step opens Sign in', async ({ page }) => {
  await boot(page);
  await page.evaluate(`(()=>{S.authMode='forgot';S.forgotStep=2;S.forgotVerified='pending';S.forgotEmail='a@b.co';renderAuthModal();document.getElementById('auth-modal').style.display='flex';})()`);
  await page.locator('#auth-modal .cu-back-btn').click();
  expect(await page.evaluate(`S.authMode`)).toBe('login');
  await expect(page.locator('#a-identifier')).toBeVisible();
});

test('a customer session without a name still draws the top bar', async ({ page }) => {
  await boot(page);
  const html = await page.evaluate(`(()=>{
    S.view='customer';S.loggedIn={id:'c1',email:'n@example.com',session_token:'t'};
    renderTopbarRight();return document.getElementById('topbar-right').innerHTML;
  })()`);
  expect(String(html)).toContain('n@example.com');
});

test('a refused breakfast spot is said and not added to the list', async ({ page }) => {
  await boot(page, {}, { staff: true, failWrite: { table: 'breakfast_spots', methods: ['POST'] } });
  const n = await page.evaluate(`(async()=>{
    S.breakfastSpots=[];S._bs='__new';S._bn='Cafe';S._bu='';
    await _bfSaveNew('_bs','_bn','_bu');return S.breakfastSpots.length;
  })()`);
  expect(n).toBe(0);
  await expect(page.locator('#err-bar-el')).toBeVisible();
});

test('an unknown heard-from code is plain text, escaped once where it is drawn', async ({ page }) => {
  await boot(page);
  expect(await page.evaluate(`heardLabel('a&b')`)).toBe('a&b');
  expect(await page.evaluate(`heardLabel('instagram')`)).not.toContain('&');
});
