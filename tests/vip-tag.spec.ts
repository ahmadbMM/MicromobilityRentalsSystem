import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// The VIP tag (the owner, 2026-09-29): gold, the letters VIP drawn in white (no crown). Its holder
// always rides on the house, every bike type, in their own name, and never sees Road Carbon in their
// own booking picker. The database enforces both (20260929090000: _apply_default_pay,
// customer_create_booking, customer_profile, _vip_no_carbon); these specs cover the app's side.
// All Supabase traffic is stubbed.

const LIVE = '2099-03-01';
const PAINT = '2099-03-02-tp';
const sessions = [
  { id: LIVE, day: 'Sunday', session_date: LIVE, status: 'open', capacity: 20, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":20}' },
  // Tee Painting: a session without a bike (VIP pays there since 2026-12-06; VVIP does not)
  { id: PAINT, day: 'Monday', session_date: '2099-03-02', status: 'open', capacity: 20, created_at: 2, event_kind: 'community', ride_kind: 'paint', open_to_all: true, needs_approval: false, paid_ride: true, bike_slots: '{"_time":"18:00 - 20:00","_total":20}' },
];
const tags = [
  { id: 'tag_saturday', slug: 'saturday', name: 'Community', color: '#4aa8f8', locked: true, auto_grant: false },
  { id: 'tag_vip', slug: 'vip', name: 'VIP', color: '#a67c00', locked: true, auto_grant: false },
  { id: 'tag_vvip', slug: 'vvip', name: 'VVIP', color: '#b08d57', locked: true, auto_grant: false },
];
const customers = [
  { id: 'v1', name: 'Vera Vip', email: 'vera@example.test', phone: '0500000011', height: 170, default_pay: null, created_at: '2026-01-01T00:00:00Z' },
  { id: 'w1', name: 'Wade Vvip', email: 'wade@example.test', phone: '0500000013', height: 175, default_pay: null, created_at: '2026-01-01T00:00:00Z' },
  { id: 'p1', name: 'Paul Payer', email: 'paul@example.test', phone: '0500000012', height: 180, default_pay: null, created_at: '2026-01-01T00:00:00Z' },
];
const VIP = [{ customer_id: 'v1', tag_id: 'tag_vip', added_by: 'staff', added_at: 1 }, { customer_id: 'w1', tag_id: 'tag_vvip', added_by: 'staff', added_at: 1 }];
const row = (id: string, n: number, cid: string, name: string, x: Record<string, unknown> = {}) => ({
  id, session_id: LIVE, session_day: 'Sunday', session_date: LIVE, queue_num: n, name, customer_id: cid, phone: '', email: '',
  type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 75, registered_at: '2026-09-29T10:00:00Z', ...x,
});

async function boot(page: Page, fx: Fixtures = {}) {
  await stubSupabase(page, { sessions, queue_entries: [], bikes: [], tags, customers, customer_tags: VIP, staff_options: [], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>0');
}
function patches(page: Page) {
  const out: { url: string; body: Record<string, unknown> }[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'PATCH' || !/\/rest\/v1\/queue_entries\?/.test(r.url())) return;
    try { out.push({ url: decodeURIComponent(r.url()), body: r.postDataJSON() }); } catch { /* not json */ }
  });
  return out;
}

test('the VIP chip is gold and wears the drawn letters, not its name as text', async ({ page }) => {
  await boot(page);
  await page.setViewportSize({ width: 1180, height: 820 }); // the rows' chips: a phone's compact Accounts rows leave tags to the account window (2026-12-17, item 14)
  await page.evaluate(`setStaffTab('customers');S.communityTab='accounts';renderCustomers()`);
  const chip = page.locator('#am-cust-rows .am-chip.tag-brand', { has: page.locator('.tag-logo-vip') }).first();
  await expect(chip).toBeVisible();
  await expect(chip).toHaveCSS('background-color', 'rgb(166, 124, 0)'); // #a67c00
  await expect(chip).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(chip).not.toContainText('VIP'); // drawn, as the other brand chips; the name is the title
  await expect(chip).toHaveAttribute('title', 'VIP');
  const box = await chip.locator('.tag-logo-vip').boundingBox();
  expect(box && box.width).toBeGreaterThan(16);
  expect(box && box.width).toBeLessThan(22); // the letters alone, no crown beside them, drawn small (2026-09-30)
});

test('a VIP is on the house on every bike type we rent, in their own name only; nobody else is', async ({ page }) => {
  await boot(page);
  expect(await page.evaluate(`['Road','Hybrid','Road Carbon','Any','Own'].map(ty=>_custHouseFor(S.customers.find(c=>c.id==='v1'),ty,_sessGet('${LIVE}')))`)).toEqual([true, true, true, true, false]);
  expect(await page.evaluate(`_custHouseFor(S.customers.find(c=>c.id==='p1'),'Road')`)).toBe(false);
  const own = await page.evaluate(`_applyDefaultPay({customerId:'v1',name:'Vera Vip',typePreference:'Road Carbon',paid:false,price:250})`);
  expect(own).toMatchObject({ paid: true, price: 0 });
  const friend = await page.evaluate(`_applyDefaultPay({customerId:'v1',name:'Vera Friend',typePreference:'Road',paid:false,price:75})`);
  expect(friend).toMatchObject({ paid: false, price: 75 });
  expect(await page.evaluate(`_accPay(S.customers.find(c=>c.id==='v1'))`)).toBe('Bike rentals on the house · VIP');
});

// The VVIP tag (2026-12-06): what VIP gave until that day. VIP keeps bike rentals only.
test('VIP pays on a session without a bike; VVIP rides free there and everywhere', async ({ page }) => {
  await boot(page);
  const cov = (cid: string, ty: string, sid: string) => page.evaluate(`_custHouseFor(S.customers.find(c=>c.id==='${cid}'),'${ty}',_sessGet('${sid}'))`);
  expect(await cov('v1', 'None', PAINT)).toBe(false);
  expect(await cov('w1', 'None', PAINT)).toBe(true);
  expect(await cov('w1', 'Own', LIVE)).toBe(true);
  expect(await page.evaluate(`_vipTier(S.customers.find(c=>c.id==='w1'))`)).toBe('vvip');
  const paint = await page.evaluate(`_applyDefaultPay({customerId:'v1',name:'Vera Vip',sessionId:'${PAINT}',typePreference:'None',paid:false,price:130})`);
  expect(paint).toMatchObject({ paid: false, price: 130 });
  const vv = await page.evaluate(`_applyDefaultPay({customerId:'w1',name:'Wade Vvip',sessionId:'${PAINT}',typePreference:'None',paid:false,price:130})`);
  expect(vv).toMatchObject({ paid: true, price: 0 });
  expect(await page.evaluate(`_accPay(S.customers.find(c=>c.id==='w1'))`)).toBe('On the house · VVIP');
  // Road Carbon stays hidden from both in their own picker
  expect(await page.evaluate(`[_vipTier({id:'v1'}),_vipTier({id:'p1'})]`)).toEqual(['vip', '']);
});

test('the VVIP chip is black, edged and lettered in champagne', async ({ page }) => {
  await boot(page);
  await page.setViewportSize({ width: 1180, height: 820 }); // the rows' chips: a phone's compact Accounts rows leave tags to the account window (2026-12-17, item 14)
  await page.evaluate(`setStaffTab('customers');S.communityTab='accounts';renderCustomers()`);
  const chip = page.locator('#am-cust-rows .am-chip.tag-brand', { has: page.locator('.tag-logo-vvip') }).first();
  await expect(chip).toBeVisible();
  await expect(chip).toHaveCSS('background-color', 'rgb(18, 18, 18)');
  await expect(chip).toHaveCSS('border-top-color', 'rgb(176, 141, 87)'); // #b08d57
  await expect(chip.locator('.tag-logo-vvip')).toHaveCSS('background-color', 'rgb(176, 141, 87)');
  await expect(chip).toHaveAttribute('title', 'VVIP');
});

test('giving VIP leaves a Tee Painting booking to pay; giving VVIP puts it on the house', async ({ page }) => {
  await boot(page, {
    customer_tags: [],
    queue_entries: [row('q1', 1, 'v1', 'Vera Vip'), row('q3', 1, 'v1', 'Vera Vip', { session_id: PAINT, session_date: '2099-03-02', session_day: 'Monday', type_preference: 'None', price: 130 })],
  });
  const ps = patches(page);
  await page.evaluate(`showTagGrantModal('v1','tag_vip')`);
  await page.evaluate(`saveTagGrant()`);
  await expect.poll(() => ps.length).toBe(1);
  expect(ps[0].url).toContain('id=eq.q1');
  ps.length = 0;
  await page.evaluate(`showTagGrantModal('v1','tag_vvip')`);
  await page.evaluate(`saveTagGrant()`);
  await expect.poll(() => ps.length).toBe(1);
  expect(ps[0].url).toContain('id=eq.q3');
  expect(ps[0].body).toEqual({ paid: true, price: 0 });
  expect(await page.evaluate(`_vipTier({id:'v1'})`)).toBe('vvip');
  // never both (2026-12-06): VVIP took VIP off the account
  expect(await page.evaluate(`S.customerTags.filter(ct=>ct.customer_id==='v1').map(ct=>ct.tag_id)`)).toEqual(['tag_vvip']);
  // and VIP given back takes VVIP off; the Tee Painting booking goes back to pay
  ps.length = 0;
  await page.evaluate(`showTagGrantModal('v1','tag_vip')`);
  await page.evaluate(`saveTagGrant()`);
  await expect.poll(() => ps.length).toBe(1);
  expect(ps[0].url).toContain('id=eq.q3');
  expect(ps[0].body).toMatchObject({ paid: false }); // at the session's fare (this fixture sets none)
  expect(await page.evaluate(`S.customerTags.filter(ct=>ct.customer_id==='v1').map(ct=>ct.tag_id)`)).toEqual(['tag_vip']);
});

test('giving VIP puts the live bookings in their name on the house at once; taking it away puts them back', async ({ page }) => {
  await boot(page, {
    customer_tags: [],
    queue_entries: [row('q1', 1, 'v1', 'Vera Vip'), row('q2', 2, 'v1', 'Vera Friend')],
  });
  const ps = patches(page);
  await page.evaluate(`showTagGrantModal('v1','tag_vip')`);
  await page.evaluate(`saveTagGrant()`);
  await expect.poll(() => ps.length).toBe(1);
  expect(ps[0].url).toContain('id=eq.q1');
  expect(ps[0].body).toEqual({ paid: true, price: 0 });
  expect(await page.evaluate(`_isVip({id:'v1'})`)).toBe(true);

  ps.length = 0;
  await page.evaluate(`toggleCustTag('v1','tag_vip');toggleCustTag('v1','tag_vip')`); // a held tag comes off on the second tap (2026-10-28)
  await expect.poll(() => ps.length).toBe(1);
  expect(ps[0].url).toContain('id=eq.q1');
  expect(ps[0].body).toEqual({ paid: false, price: 75 });
  expect(await page.evaluate(`_isVip({id:'v1'})`)).toBe(false);
});

// The Staff tag (2026-12-30): "acts the same way the VIP tag does".
test('Staff has VIP\'s terms, its own chip and its own door', async ({ page }) => {
  const staffTag = { id: 'tag_staff', slug: 'staff', name: 'Staff', color: '#067a48', locked: true, auto_grant: false };
  await boot(page, {
    tags: [...tags, staffTag], customer_tags: [],
    queue_entries: [row('q1', 1, 'v1', 'Vera Vip'), row('q2', 2, 'v1', 'Vera Friend'), row('q3', 1, 'v1', 'Vera Vip', { session_id: PAINT, session_date: '2099-03-02', session_day: 'Monday', type_preference: 'None', price: 130 })],
  });
  const ps = patches(page), doors: string[] = [];
  page.on('request', (r) => { const m = /rpc\/(staff_set_\w+)/.exec(r.url()); if (m) doors.push(m[1]); });
  await page.evaluate(`showTagGrantModal('v1','tag_staff')`);
  await page.evaluate(`saveTagGrant()`);
  await expect.poll(() => ps.length).toBe(1); // their own bike rental only: not the friend, not Tee Painting
  expect(ps[0].url).toContain('id=eq.q1');
  expect(ps[0].body).toEqual({ paid: true, price: 0 });
  expect(doors).toEqual(['staff_set_staff_tag']);
  const has = (ty: string, sid: string) => page.evaluate(`_custHouseFor(S.customers.find(c=>c.id==='v1'),'${ty}',_sessGet('${sid}'))`);
  expect([await has('Road', LIVE), await has('Own', LIVE), await has('None', PAINT)]).toEqual([true, false, false]);
  expect(await page.evaluate(`_vipTier({id:'v1'})`)).toBe('vip'); // what hides Road Carbon from their own picker
  expect(await page.evaluate(`_accPay(S.customers.find(c=>c.id==='v1'))`)).toBe('Bike rentals on the house · Staff');
  // the chip on Accounts, and the account editor's note
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.evaluate(`setStaffTab('customers');S.communityTab='accounts';renderCustomers()`);
  const chip = page.locator('#am-cust-rows .am-chip.tag-brand', { has: page.locator('.tag-logo-staff') }).first();
  await expect(chip).toHaveCSS('background-color', 'rgb(0, 229, 133)');
  await expect(chip).toHaveAttribute('title', 'Staff');
  await page.evaluate(`showEditCustomerModal('v1')`);
  await expect(page.locator('#new-acct-modal .cmy-cf-staff')).toContainText('Bike rentals on the house on every session');
  await page.evaluate(`closeCustFormModal()`);
  // beside VVIP: VVIP's terms win, Staff stays, and both marks show on a booking
  await page.evaluate(`_ctMerge([{customer_id:'v1',tag_id:'tag_vvip',added_by:'staff',added_at:1}])`);
  expect(await page.evaluate(`[_vipTier({id:'v1'}),S.customerTags.map(ct=>ct.tag_id).sort().join()]`)).toEqual(['vvip', 'tag_staff,tag_vvip']);
  await page.evaluate(`S.customerTags=S.customerTags.filter(ct=>ct.tag_id!=='tag_vvip')`);
  // taken off: the booking pays again
  ps.length = 0;
  await page.evaluate(`toggleCustTag('v1','tag_staff');toggleCustTag('v1','tag_staff')`);
  await expect.poll(() => ps.length).toBe(1);
  expect(ps[0].body).toEqual({ paid: false, price: 75 });
});

test('the account editor says a VIP is on the house whatever its payment settings say', async ({ page }) => {
  await boot(page);
  await page.evaluate(`showEditCustomerModal('v1')`);
  const note = page.locator('#new-acct-modal .cmy-cf-vip');
  await expect(note).toContainText('Bike rentals on the house on every session');
  await expect(note.locator('.tag-logo-vip')).toHaveCount(1);
  await page.evaluate(`closeCustFormModal()`);
  await page.evaluate(`showEditCustomerModal('w1')`);
  const vv = page.locator('#new-acct-modal .cmy-cf-vvip');
  await expect(vv).toContainText('Always on the house, every bike type');
  await expect(vv.locator('.tag-logo-vvip')).toHaveCount(1);
  await page.evaluate(`closeCustFormModal()`);
  await page.evaluate(`showEditCustomerModal('p1')`);
  await expect(page.locator('#new-acct-modal .modal-box')).toBeVisible();
  await expect(page.locator('#new-acct-modal .cmy-cf-vip')).toHaveCount(0);
});

// The rider's own app reads no tags: customer_profile tells a VIP 'house' and Road Carbon hidden.
test("a rider's app hides Road Carbon and prices every type at 0 when the profile says VIP", async ({ page }) => {
  await stubSupabase(page, {
    sessions, 'rpc:list_sessions': sessions, queue_entries: [], bikes: [],
    'rpc:customer_profile': [{ id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', hidden_types: 'Road Carbon', default_pay: 'house' }],
  });
  await loginCustomer(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`selectEvent('jcc')`);
  await expect.poll(() => page.evaluate(`_regTypeHidden('Road Carbon')`)).toBe(true);
  expect(await page.evaluate(`[_regTypeHidden('Road'),_regHouseFor('Road'),_regHouseFor('Hybrid')]`)).toEqual([false, true, true]);
});

// A VIP's own app since 2026-12-06: customer_profile says 'vip', bike rentals only.
test("a rider's app prices bike rentals at 0 but not a session without a bike when the profile says vip", async ({ page }) => {
  await stubSupabase(page, {
    sessions, 'rpc:list_sessions': sessions, queue_entries: [], bikes: [],
    'rpc:customer_profile': [{ id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', hidden_types: 'Road Carbon', default_pay: 'vip' }],
  });
  await loginCustomer(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`selectEvent('jcc')`);
  await expect.poll(() => page.evaluate(`_regTypeHidden('Road Carbon')`)).toBe(true);
  expect(await page.evaluate(`[_regHouseFor('Road',_sessGet('${LIVE}')),_regHouseFor('Own',_sessGet('${LIVE}')),_regHouseFor('None',_sessGet('${PAINT}'))]`)).toEqual([true, false, false]);
});

test("a rider who is not VIP keeps Road Carbon (and the tag check runs on the rider's side without the staff code)", async ({ page }) => {
  await stubSupabase(page, {
    sessions, 'rpc:list_sessions': sessions, queue_entries: [], bikes: [],
    'rpc:customer_profile': [{ id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', hidden_types: null, default_pay: null }],
  });
  await loginCustomer(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`selectEvent('jcc')`);
  await expect.poll(() => page.evaluate(`S.loggedIn&&S.loggedIn.default_pay`)).toBe(null);
  expect(await page.evaluate(`[_regTypeHidden('Road Carbon'),_regHouseFor('Road')]`)).toEqual([false, false]);
});

test('a refused reprice is said, and the booking is read back as the database holds it', async ({ page }) => {
  await boot(page, { customer_tags: [], queue_entries: [row('q1', 1, 'v1', 'Vera Vip')] });
  await page.route(/\/rest\/v1\/queue_entries\?/, (route) => route.request().method() === 'PATCH'
    ? route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: '42501', message: 'new row violates row-level security policy for table "queue_entries"' }) })
    : route.fallback());
  await page.evaluate(`showTagGrantModal('v1','tag_vip')`);
  await page.evaluate(`saveTagGrant()`);
  await expect(page.locator('#err-bar-el')).toBeVisible();
  // the row went back to what the server still says: not paid, at the Road price
  await expect.poll(() => page.evaluate(`(()=>{const e=S.queue.find(x=>x.id==='q1');return e&&[e.paid,e.price];})()`)).toEqual([false, 75]);
});
