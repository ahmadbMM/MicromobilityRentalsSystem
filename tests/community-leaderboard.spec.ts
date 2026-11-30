import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Customers and Community are two sections (the owner, 2026-10-07: "make a separate customer management/dashboard
// page and a separate community management dashboard page ... i dont want the leaderboard and statistics to be with
// the community page"). The rider leaderboard and the community statistics are Analytics views again (they were
// Community's first two tabs from 2026-09-25); the accounts list is in both sections, Community's holding its members.
const sessions = [{ id: 's1', day: 'Friday', session_date: '2026-09-18', capacity: 20, status: 'closed', created_at: 1 }];
const ride = (id: string, qn: number, name: string, cust: string) => ({
  id, session_id: 's1', session_day: 'Friday', session_date: '2026-09-18', queue_num: qn,
  name, phone: '', customer_id: cust, status: 'done', paid: true, price: 57.5,
  type_preference: 'Hybrid', registered_at: '2026-09-17T10:00:00Z', ride_duration: 60,
});
const queue_entries = [
  ride('e1', 1, 'Amal Top', 'c1'), ride('e2', 2, 'Amal Top', 'c1'), ride('e3', 3, 'Badr Next', 'c2'),
];
const customers = [
  { id: 'c1', name: 'Amal Top', created_at: '2026-01-01' },
  { id: 'c2', name: 'Badr Next', created_at: '2026-01-02' },
];

async function staff(page: Page) {
  await stubSupabase(page, { sessions, queue_entries, customers });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
}

test('People (the old Customers address too) opens on its overview, every tab of both old sections in one row', async ({ page }) => {
  await staff(page);
  await page.evaluate(`setStaffTab('customers')`);
  expect(await page.evaluate('S.staffTab')).toBe('community');
  const tab = page.locator('#tab-community');
  await expect(tab.locator('.page-title')).toHaveText('People');
  const pills = tab.locator('.filter-row').first().locator('.filter-pill');
  // five groups since staff round s10 (item 35): each group's own views in a second row once it is open; the Overview
  // group's second row is Overview and Summary (item 16)
  await expect(pills).toHaveText(['Overview', /^Accounts/, 'Membership', 'Recognition', 'Activity', 'More', 'Community desk']); // New nationalities is in Membership and the Community desk is last since 2026-11-30
  await expect(tab.locator('.ppl-sub .filter-pill')).toHaveText(['Overview', 'Summary']);
  await expect(pills.first()).toHaveClass(/active/);
  await expect(tab.locator('.dash-row', { hasText: 'Badr Next' })).toHaveCount(1); // the newest accounts
  await expect(tab.locator('.dash-kpi')).toHaveCount(0); // the figures are the Summary's (staff round s10)
  await tab.locator('.ppl-sub .filter-pill', { hasText: 'Summary' }).click();
  expect(await page.evaluate('location.pathname')).toBe('/people/summary');
  await expect(pills.first()).toHaveClass(/active/); // still the Overview group
  await expect(tab.locator('.dash-kpi', { hasText: /^\S*Accounts$/ }).locator('strong')).toHaveText('2');
  // a figure opens its list
  await tab.locator('.dash-kpi', { hasText: /^\S*Accounts$/ }).click();
  await expect(pills.nth(1)).toHaveClass(/active/); // the Accounts group
  await expect(tab.locator('#am-cust-rows')).toContainText('Amal Top');
  expect(await page.evaluate('location.pathname')).toBe('/people/accounts');
  // a tab this device never heard of lands on the overview
  await page.evaluate(`S.communityTab='nope';renderCustomers()`);
  await expect(pills.first()).toHaveClass(/active/);
});

test('Members is a switch on Accounts, not a page; no leaderboard', async ({ page }) => {
  await staff(page);
  await page.evaluate(`setStaffTab('community');setCommTab('summary')`);
  const tab = page.locator('#tab-community');
  await expect(tab).not.toContainText('Leaderboard');
  await expect(tab.locator('.dash-kpi', { hasText: 'Community members' })).toHaveCount(1);
  // Members lists the community's members only: neither fixture account holds the tag
  await tab.locator('.dash-kpi', { hasText: 'Community members' }).click();
  await expect(tab.locator('.ppl-scope .toggle-btn.active')).toHaveText('Members');
  await expect(tab.locator('#am-cust-rows')).not.toContainText('Amal Top');
  expect(await page.evaluate('location.pathname')).toBe('/people/members');
});

test('the leaderboard and the statistics are Analytics views, and their controls repaint there', async ({ page }) => {
  await staff(page);
  await page.evaluate(`S.anView='leaderboard';setStaffTab('analytics')`);
  const tab = page.locator('#tab-analytics');
  await expect(tab.locator('.an-nav-btn.active')).toHaveAttribute('data-anview', 'leaderboard');
  await expect(tab.locator('#an-lb-host .form-title', { hasText: 'Leaderboard' })).toHaveCount(1);
  await expect(tab.locator('#an-lb-host').getByText('Amal Top').first()).toBeVisible();
  await page.evaluate(`setLb('lbWindow','month')`);
  await expect(tab.locator('#an-lb-host .filter-pill.active', { hasText: 'This month' })).toHaveCount(1);
  expect(await page.evaluate('S.staffTab')).toBe('analytics');
  await tab.locator('.an-nav-btn[data-anview="community"]').click();
  await expect(tab.locator('#an-cs-host').getByText('Milestone watch').first()).toBeVisible();
  await expect(tab.locator('#an-lb-host')).toBeHidden();
  expect(await page.evaluate('location.pathname')).toBe('/analytics/community');
});

test('old addresses land where their page is now', async ({ page }) => {
  for (const [from, to] of [['/community/stats', '/analytics/community'], ['/community/accounts', '/people/accounts'], ['/community/duplicates', '/people/duplicates'], ['/history/customers', '/people/activity'], ['/customers/flagged', '/people/flagged'], ['/community/members', '/people/members'], ['/community/applications/learning', '/people/applications/learning']]) {
    await stubSupabase(page, { sessions, queue_entries, customers });
    await unlockStaff(page);
    await page.goto(from);
    await waitForSb(page);
    await expect.poll(() => page.evaluate('location.pathname'), { message: from }).toBe(to);
  }
});
