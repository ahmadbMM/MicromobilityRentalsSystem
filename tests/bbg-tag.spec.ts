import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// The BBG tag (the user, 2026-12-31: "create a new bagde called BBG it's for the owners, they can see do and get
// everything for free they have access and visibility to everything"): an owner's rider account. Everything on the house
// for every rider they book, every session bookable, on the booking side only. The database enforces it
// (20261231220000); these specs cover the app's side. All Supabase traffic is stubbed.

const LIVE = '2099-03-01', FULL = '2099-03-03', OFF = '2099-03-04', PAINT = '2099-03-02-tp';
const base = { day: 'Sunday', capacity: 20, bike_slots: '{"_time":"21:00 - 23:00","_total":20}' };
const sessions = [
  { ...base, id: LIVE, session_date: LIVE, status: 'open', created_at: 1 },
  { ...base, id: PAINT, session_date: '2099-03-02', status: 'closed', created_at: 2, event_kind: 'community', ride_kind: 'paint', open_to_all: true, needs_approval: false, paid_ride: true },
  { ...base, id: FULL, session_date: FULL, status: 'full', created_at: 3, closed_types: ['Road'], public_at: '2099-03-02T00:00:00Z' },
  { ...base, id: OFF, session_date: OFF, status: 'cancelled', created_at: 4 },
];
const tags = [{ id: 'tag_bbg', slug: 'bbg', name: 'BBG', color: '#8a6416', locked: true, auto_grant: false }];
const customers = [{ id: 'v1', name: 'Olive Owner', email: 'olive@example.test', phone: '0500000011', height: 170, default_pay: null, created_at: '2026-01-01T00:00:00Z' }];
const row = (id: string, n: number, name: string, x: Record<string, unknown> = {}) => ({
  id, session_id: LIVE, session_day: 'Sunday', session_date: LIVE, queue_num: n, name, customer_id: 'v1', phone: '', email: '',
  type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 75, registered_at: '2026-12-31T10:00:00Z', ...x,
});

test.describe('@staff:tags The BBG tag', () => {
  test('giving it puts every rider on the account on the house, through its own door; taking it off puts them back', async ({ page }) => {
    await stubSupabase(page, {
      sessions, bikes: [], tags, customers, customer_tags: [], staff_options: [],
      queue_entries: [row('q1', 1, 'Olive Owner'), row('q2', 2, 'Olive Friend'), row('q3', 1, 'Olive Owner', { session_id: PAINT, session_date: '2099-03-02', type_preference: 'None', price: 130 })],
    });
    await unlockStaff(page);
    const ps: { id: string; body: unknown }[] = [], doors: string[] = [];
    page.on('request', (r) => {
      const d = /rpc\/(staff_set_\w+)/.exec(r.url());
      if (d) doors.push(d[1]);
      const m = /\/rest\/v1\/queue_entries\?(?:.*&)?id=eq\.(\w+)/.exec(r.url());
      if (m && r.method() === 'PATCH') ps.push({ id: m[1], body: r.postDataJSON() });
    });
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('(S.customers||[]).length>0');
    await page.evaluate(`showTagGrantModal('v1','tag_bbg')`);
    await page.evaluate(`saveTagGrant()`);
    await expect.poll(() => ps.map((p) => p.id).sort()).toEqual(['q1', 'q2', 'q3']);
    for (const p of ps) expect(p.body).toEqual({ paid: true, price: 0 });
    expect(doors).toEqual(['staff_set_bbg']);
    expect(await page.evaluate(`_vipTier({id:'v1'})`)).toBe('bbg');
    expect(await page.evaluate(`_accPay(S.customers[0])`)).toBe('On the house · BBG');
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.evaluate(`setStaffTab('customers');S.communityTab='accounts';renderCustomers()`);
    const chip = page.locator('#am-cust-rows .am-chip.tag-brand', { has: page.locator('.tag-logo-bbg') }).first();
    await expect(chip.locator('.tag-logo-bbg')).toHaveCSS('background-image', /linear-gradient/);
    await expect(chip).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(chip).toHaveAttribute('title', 'BBG');
    await page.evaluate(`showEditCustomerModal('v1')`);
    await expect(page.locator('#new-acct-modal .cmy-cf-bbg')).toContainText('everything on the house');
    await page.evaluate(`closeCustFormModal()`);
    ps.length = 0;
    await page.evaluate(`toggleCustTag('v1','tag_bbg');toggleCustTag('v1','tag_bbg')`);
    await expect.poll(() => ps.map((p) => p.id).sort()).toEqual(['q1', 'q2', 'q3']);
    expect(ps.find((p) => p.id === 'q2')!.body).toEqual({ paid: false, price: 75 });
  });
});

async function rider(page: Page, perks: string | null, fx: Fixtures = {}) {
  await stubSupabase(page, {
    sessions, 'rpc:list_sessions': sessions, queue_entries: [], bikes: [],
    'rpc:customer_profile': [{ id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', hidden_types: null, default_pay: perks ? 'house' : null, perks }], ...fx,
  });
  await loginCustomer(page);
  await page.goto('/');
  await waitForSb(page);
  await expect.poll(() => page.evaluate(`S.loggedIn&&S.loggedIn.perks`)).toBe(perks);
}

test('an owner\'s own app: every session open, everything free, the chip beside their name', async ({ page }) => {
  await rider(page, 'bbg');
  await expect.poll(() => page.evaluate(`['${LIVE}','${PAINT}','${FULL}','${OFF}'].map(id=>_sessGet(id).status)`)).toEqual(['open', 'open', 'open', 'cancelled']);
  expect(await page.evaluate(`(()=>{const s=_sessGet('${FULL}');return [s.closed_types,s.public_at,s._b0.status];})()`)).toEqual([null, null, 'full']);
  expect(await page.evaluate(`[priceForType('Road'),priceForType('Road Carbon'),_regTypeHidden('Road Carbon'),_evSeatPrice(_sessGet('${PAINT}')),_sessFromPrice(_sessGet('${LIVE}'))]`)).toEqual([0, 0, false, 0, 'Free']);
  await page.evaluate(`setCustTab('account')`);
  await expect(page.locator('#tab-account .acc-id-n .bbg-mk')).toHaveAttribute('aria-label', 'BBG');
  // signed out: the sessions read as everyone sees them
  await page.evaluate(`S.loggedIn=null;clearSession();_bbgLay()`);
  expect(await page.evaluate(`[_sessGet('${FULL}').status,priceForType('Road')]`)).toEqual(['full', 75]);
});

test('any other rider\'s app is as it was', async ({ page }) => {
  await rider(page, null);
  expect(await page.evaluate(`[_sessGet('${FULL}').status,_sessGet('${PAINT}').status,priceForType('Road'),_bbgMe()]`)).toEqual(['full', 'closed', 75, false]);
  await page.evaluate(`setCustTab('account')`);
  await expect(page.locator('#tab-account .acc-id-n')).toBeVisible();
  await expect(page.locator('#tab-account .bbg-mk')).toHaveCount(0);
});
