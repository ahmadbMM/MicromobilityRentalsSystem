import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// Every community member gives their profession and company or school (the user, 2026-12-06: "force community members
// the next time they open the website or login to ask them for their profession and company/school unskippable"). The
// server asks both of a member with none on file (_customer_asks, 20261206170000); the check-up opens when the site
// opens signed in, with no "I don't have one", and Log out as the only other way off. Staff flagging either on an
// account that is not a member keeps "I don't have one". Every person here is made up.

const S1 = '2099-01-01';
const sessions = [{ id: S1, session_date: S1, day: 'Sunday', status: 'open', capacity: 20, created_at: 1, event_kind: 'jcc' }];

function rpcBodies(page: Page, fn: string) {
  const out: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && new RegExp(`/rpc/${fn}(\\?|$)`).test(r.url())) out.push(r.postDataJSON()); });
  return out;
}
async function open(page: Page, member: boolean) {
  await stubSupabase(page, {
    sessions, queue_entries: [], 'rpc:my_bookings': [],
    'rpc:customer_profile': [{ id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001' }],
    'rpc:customer_fix_fields': ['profession', 'workplace'],
    'rpc:customer_fix_save': [],
    'rpc:community_member': member,
  });
  const sent = rpcBodies(page, 'customer_fix_save');
  await loginCustomer(page, { id: 'c1', phone: '0500000001' });
  await page.goto('/');
  await waitForSb(page);
  await expect(page.locator('#fix-gate .fx-box')).toBeVisible();
  return sent;
}

test.describe('@customer:fix a community member without a profession or company', () => {
  test('both are required: no "I don\'t have one", no way off but Log out, and both are saved', async ({ page }) => {
    const sent = await open(page, true);
    await expect(page.locator('#fix-gate .fx-none')).toHaveCount(0);
    await expect(page.locator('#fix-gate .gate-out')).toBeVisible();
    await expect(page.locator('.fx-item[data-fx="workplace"]')).toContainText('Company or school');
    await page.keyboard.press('Escape');
    await expect(page.locator('#fix-gate .fx-box')).toBeVisible();
    await page.click('#fx-save');
    await expect(page.locator('.fx-item[data-fx="profession"].err')).toBeVisible();
    await expect(page.locator('.fx-item[data-fx="workplace"].err')).toBeVisible();
    expect(sent).toHaveLength(0);
    await page.fill('#fx-profession', 'Engineer');
    await page.fill('#fx-workplace', 'KAUST');
    await page.click('#fx-save');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].p_values).toEqual({ profession: 'Engineer', workplace: 'KAUST' });
    await expect(page.locator('#fix-gate .fx-box')).toHaveCount(0);
  });

  test('on an account that is not a member, staff flags keep "I don\'t have one"', async ({ page }) => {
    await open(page, false);
    await expect(page.locator('#fix-gate .fx-none')).toHaveCount(2);
  });
});
