import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, captureBookingRows, type Fixtures } from './helpers/supabase';

// The T-shirt size (the user, 2026-12-18: "ask all saturday social ride that is held on 26/12/2026 for their t shirt sizes
// XS S M L XL 2XL add it as a step in registration ... ask all already registered riders for it and show it in the staff
// panel ... add it as a field in account page but optional for now"; then "force them to add the size it's not optional";
// migration 20261218160000). A session with ask_shirt asks it: a booking step of its own (required), the check-up's
// 'shirt' ask for riders already booked, My Account's Riding page (optional) and the staff screens (staff_shirt_sizes).
// Invented riders only.

const SAT = '2099-12-26-2', SAT2 = '2099-12-19-2';
const sat = (id: string, x: Record<string, unknown> = {}) => ({ id, session_date: id.slice(0, 10), day: 'Saturday', status: 'open', capacity: 30, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, paid_ride: false, spots: 30,
  bike_slots: '{"_time":"06:00 - 06:30"}', title: 'Saturday Social Ride', ...x });

function rpcBodies(page: Page, fn: string) {
  const out: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && new RegExp(`/rpc/${fn}(\\?|$)`).test(r.url())) out.push(r.postDataJSON()); });
  return out;
}

test.describe('@customer:reserve the T-shirt size step', () => {
  async function step(page: Page, sid: string, fx: Fixtures = {}) {
    await stubSupabase(page, { sessions: [sat(SAT, { ask_shirt: true }), sat(SAT2)], bikes: [], queue_entries: [], 'rpc:community_member': true,
      'rpc:customer_shirt': [{ size: null, asked: false }], 'rpc:customer_set_shirt': true, ...fx });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
    await page.goto('/');
    await waitForSb(page);
    const rows = await captureBookingRows(page);
    const order: string[] = [];
    page.on('request', (r) => { const m = /\/rpc\/(customer_set_shirt|customer_create_booking)\b/.exec(r.url()); if (m && r.method() === 'POST') order.push(m[1]); });
    await page.evaluate(`S.selEvent='community';S.selSession='${sid}';S.regStep=2;S.regBikeHeights=['175'];S.regBikeTypes=['Own'];S.regRideGroup='beg';setCustTab('register')`);
    return { rows, order };
  }

  test('the ride that asks has a step of its own: Continue waits for a size, and the size is saved before the booking', async ({ page }) => {
    const { rows, order } = await step(page, SAT);
    const sent = rpcBodies(page, 'customer_set_shirt');
    await page.evaluate('regNextToReview()');
    await expect(page.locator('#reg-h')).toHaveText('T-shirt size');
    await expect(page.locator('#tab-register .tsz-b')).toHaveText(['XS', 'S', 'M', 'L', 'XL', '2XL']);
    await expect(page.locator('#tsz-next')).toBeDisabled();
    await page.locator('#tab-register .tsz-b', { hasText: /^L$/ }).click();
    await expect(page.locator('#tab-register .tsz-b[data-v="L"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#tsz-next')).toBeEnabled();
    await page.locator('#tsz-next').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    await expect(page.locator('#tab-register .tsz-rv')).toHaveText('Shirt L');
    await page.evaluate(`S.waiverOk=true;S._waiverSess='${SAT}';submitReg()`);
    await expect.poll(() => rows.length).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ p_id: 'c1', p_size: 'L' });
    expect(order).toEqual(['customer_set_shirt', 'customer_create_booking']);
  });

  test('the account\'s size is picked already; Book without one goes back to the step and books nothing', async ({ page }) => {
    const { rows } = await step(page, SAT, { 'rpc:customer_shirt': [{ size: 'XL', asked: false }] });
    const sent = rpcBodies(page, 'customer_set_shirt');
    await page.evaluate('regNextToReview()');
    await expect(page.locator('#tab-register .tsz-b[data-v="XL"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#tsz-next')).toBeEnabled();
    // a review reached with no size (a saved state, another path): Book sends the rider to the step
    await page.evaluate(`S.regShirt=null;S.regStep=3;S._tsz=null;renderRegister();S.waiverOk=true;S._waiverSess='${SAT}';submitReg()`);
    await expect.poll(() => page.evaluate('S.regStep')).toBe(2.7);
    await expect(page.locator('#reg-h')).toHaveText('T-shirt size');
    expect(rows).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });

  test('a Saturday ride that does not ask goes from the riders to the review, as before', async ({ page }) => {
    const { rows } = await step(page, SAT2);
    const sent = rpcBodies(page, 'customer_set_shirt');
    await page.evaluate('regNextToReview()');
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    await expect(page.locator('#tab-register .tsz-b')).toHaveCount(0);
    await page.evaluate(`S.waiverOk=true;S._waiverSess='${SAT2}';submitReg()`);
    await expect.poll(() => rows.length).toBe(1);
    expect(sent).toHaveLength(0);
  });

  test('the server\'s SHIRT_SIZE refusal opens the step again', async ({ page }) => {
    await step(page, SAT);
    await page.evaluate(`_bookRefused({code:'P0001',message:'SHIRT_SIZE'},_sessDisp('${SAT}'))`);
    await expect.poll(() => page.evaluate('S.regStep')).toBe(2.7);
    await expect(page.locator('#reg-h')).toHaveText('T-shirt size');
  });
});

test.describe('@customer:fix the T-shirt size for riders already booked', () => {
  async function open(page: Page, fields: string[]) {
    await stubSupabase(page, {
      sessions: [sat(SAT, { ask_shirt: true })], queue_entries: [], 'rpc:my_bookings': [],
      'rpc:customer_profile': [{ id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', socials: null }],
      'rpc:customer_fix_fields': fields, 'rpc:customer_fix_save': [],
      'rpc:customer_shirt': [{ size: null, asked: true }], 'rpc:community_member': true,
    });
    const sent = rpcBodies(page, 'customer_fix_save');
    await loginCustomer(page, { id: 'c1', phone: '0500000001' });
    await page.goto('/');
    await waitForSb(page);
    return sent;
  }

  test('alone it says why, has six sizes and no way round it; the pick is saved as {"shirt": ...}', async ({ page }) => {
    const sent = await open(page, ['shirt']);
    const box = page.locator('#fix-gate .fx-box');
    await expect(box).toBeVisible();
    await expect(page.locator('#fx-title')).toHaveText('Your T-shirt for the Saturday Social Ride');
    const item = box.locator('.fx-item[data-fx="shirt"]');
    await expect(item.locator('.tsz-b')).toHaveText(['XS', 'S', 'M', 'L', 'XL', '2XL']);
    await expect(item.locator('.fx-none')).toHaveCount(0); // no "I don't have one"
    await page.keyboard.press('Escape');
    await expect(box).toBeVisible();
    await page.click('#fx-save');
    await expect(item.locator('.pg-msg')).toHaveText('Pick your T-shirt size.');
    expect(sent).toHaveLength(0);
    await item.locator('.tsz-b', { hasText: '2XL' }).click();
    await expect(item.locator('.pg-msg')).toHaveCount(0);
    await page.click('#fx-save');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].p_values).toEqual({ shirt: '2XL' });
    await expect(page.locator('#fix-gate .fx-box')).toHaveCount(0);
  });

  test('with another ask it is one item of the check-up', async ({ page }) => {
    const sent = await open(page, ['instagram', 'shirt']);
    await expect(page.locator('#fix-gate .fx-box')).toBeVisible();
    await page.fill('#fx-soc-instagram', 'spec.rider');
    await page.locator('.fx-item[data-fx="shirt"] .tsz-b', { hasText: /^S$/ }).click();
    await page.click('#fx-save');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].p_values).toEqual({ instagram: 'spec.rider', shirt: 'S' });
  });
});

test.describe('@customer:account the T-shirt size field', () => {
  async function account(page: Page, fx: Fixtures) {
    await stubSupabase(page, { sessions: [], queue_entries: [], 'rpc:my_bookings': [], 'rpc:customer_set_shirt': true, 'rpc:customer_set_height': true, ...fx });
    await loginCustomer(page, { height: 175, type_preference: 'Road' });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('account','riding')`);
  }

  test('optional: Not set and the six sizes, the account\'s marked; a change saves with the page and Not set clears', async ({ page }) => {
    const sent = rpcBodies(page, 'customer_set_shirt');
    await account(page, { 'rpc:customer_shirt': [{ size: 'M', asked: false }] });
    const f = page.locator('#acc-tsz');
    await expect(f.locator('label')).toContainText('T-shirt size');
    await expect(f.locator('label')).toContainText('optional');
    await expect(f.locator('.tsz-b')).toHaveText(['Not set', 'XS', 'S', 'M', 'L', 'XL', '2XL']);
    await expect(f.locator('.tsz-b[data-v="M"]')).toHaveAttribute('aria-checked', 'true');
    await f.locator('.tsz-b', { hasText: 'Not set' }).click();
    await page.click('#acc-save-riding');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ p_id: 'c1', p_size: '' });
  });

  test('clearing while a booked ride asks for it is refused in words', async ({ page }) => {
    await account(page, { 'rpc:customer_shirt': [{ size: 'L', asked: false }],
      'rpc:customer_set_shirt': { __rpcError: { status: 400, code: '22023', message: 'BAD_INPUT', details: 'shirt' } } });
    const f = page.locator('#acc-tsz');
    await f.locator('.tsz-b', { hasText: 'Not set' }).click();
    await page.click('#acc-save-riding');
    await expect(page.locator('#acc-tsz-err')).toHaveText('A ride you booked needs your T-shirt size, so it cannot be cleared. You can change it.');
  });

  test('a database from before the field shows none', async ({ page }) => {
    await account(page, { 'rpc:customer_shirt': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.customer_shirt in the schema cache' } } });
    await expect(page.locator('#acc-tsz-host')).toBeAttached();
    await expect(page.locator('#acc-tsz')).toHaveCount(0);
  });
});

test.describe('@staff:satride the T-shirt sizes', () => {
  const people: [string, string][] = [['c1', 'Sara Haddad'], ['c2', 'Omar Aziz'], ['c3', 'Lina Farouk']];
  const row = (sid: string, n: number, cid: string, name: string, st = 'waiting') => ({ id: `q${n}`, name, customer_id: cid, phone: '05500000' + n, session_id: sid, session_day: 'Saturday',
    session_date: sid.slice(0, 10), queue_num: n, status: st, checked_in_at: st === 'waiting' ? null : '2099-12-26T03:05:00Z', paid: false, price: 0, registered_at: '2099-01-01T10:00:00Z', approval: 'approved',
    type_preference: 'Own', height: 170, ride_group: 'beg', waiver_version: '2026-10-v3' });
  const customers = people.map(([id, name], i) => ({ id, name, email: id + '@example.test', phone: '05500000' + (i + 1), height: 170, created_at: '2026-01-01T00:00:00Z' }));
  async function boot(page: Page, ask = true, st: Record<string, string> = {}) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await stubSupabase(page, { sessions: [sat(SAT, { ask_shirt: ask })], queue_entries: people.map(([c, n], i) => row(SAT, i + 1, c, n, st[c])), bikes: [], customers,
      tags: [], customer_tags: [], staff_options: [], saturday_codes: [], saturday_code_rides: [], saturday_settings: [{ link_only: false }],
      'rpc:staff_sat_marks': { ok: true, riders: [] }, 'rpc:staff_sat_records': [],
      'rpc:staff_shirt_sizes': [{ c: 'c1', s: 'M' }, { c: 'c2', s: null }, { c: 'c3', s: 'XL', g: true }], 'rpc:staff_set_shirt': 'L',
      'rpc:staff_set_shirt_got': true });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('getQueue().length>0');
  }

  test('Bookings shows each rider\'s size beside the group, and a warning chip for none', async ({ page }) => {
    await boot(page);
    await page.evaluate(`S.staffRole='admin';S.queueView='bookings';S.sfSession='${SAT}';S._sfPicked=true;S.sfStatus='all';S.sfShowFinished=true;setStaffTab('queue');renderStaffQueue()`);
    const tr = (id: string) => page.locator(`#tab-queue .queue-table tbody tr[data-id="${id}"] .tsz-chip`);
    await expect(tr('q1')).toHaveText('Shirt M');
    await expect(tr('q2')).toHaveText('Shirt ?');
    await expect(tr('q2')).toHaveClass(/tsz-nil/);
    await expect(tr('q3')).toHaveText('Shirt XL Collected');
    await expect(tr('q3')).toHaveClass(/tsz-got/);
    // the cards (a phone, a small tablet) draw the chip once a rider; it was there twice (full review 2026-12-22, app46-4)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(`renderStaffQueue()`);
    await expect(page.locator('#tab-queue .q-card[data-id="q1"] .tsz-chip')).toHaveCount(1);
  });

  test('Bookings: a tap on the chip marks the T-shirt collected, and again unmarks it', async ({ page }) => {
    await boot(page);
    const sent = rpcBodies(page, 'staff_set_shirt_got');
    await page.evaluate(`S.staffRole='admin';S.queueView='bookings';S.sfSession='${SAT}';S._sfPicked=true;S.sfStatus='all';S.sfShowFinished=true;setStaffTab('queue');renderStaffQueue()`);
    const chip = () => page.locator('#tab-queue .queue-table tbody tr[data-id="q1"] .tsz-chip');
    await expect(chip()).toHaveAttribute('aria-pressed', 'false');
    await chip().click();
    await expect(chip()).toHaveClass(/tsz-got/);
    await expect(chip()).toHaveText('Shirt M Collected');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ p_session: SAT, p_customer: 'c1', p_got: true });
    await chip().click();
    await expect(chip()).not.toHaveClass(/tsz-got/);
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).toEqual({ p_session: SAT, p_customer: 'c1', p_got: false });
  });

  test('a failed save puts the chip back', async ({ page }) => {
    await boot(page);
    await page.route(/\/rpc\/staff_set_shirt_got/, (r) => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'nope' }) }));
    await page.evaluate(`S.staffRole='admin';S.queueView='bookings';S.sfSession='${SAT}';S._sfPicked=true;S.sfStatus='all';S.sfShowFinished=true;setStaffTab('queue');renderStaffQueue()`);
    const chip = page.locator('#tab-queue .queue-table tbody tr[data-id="q1"] .tsz-chip');
    await chip.click();
    await expect(chip).not.toHaveClass(/tsz-got/);
  });

  test('the Saturday ride section counts the collected shirts, and the opened row and the size pop-up mark one', async ({ page }) => {
    await boot(page);
    const sent = rpcBodies(page, 'staff_set_shirt_got');
    await page.evaluate(`S.staffRole='admin';S._sr2Sub='list';setStaffTab('satride')`);
    const card = page.locator('#tab-satride .sr2-card-tsz');
    await expect(card.locator('.tsz-got-n')).toHaveText('T-shirts collected: 1 of 3');
    // a wide screen: the chip on the row's second line is the switch
    const chip = () => page.locator('#tab-satride .sr2-row[data-id="q2"] .sr2-l2 .tsz-chip');
    await chip().click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ p_session: SAT, p_customer: 'c2', p_got: true });
    await expect(card.locator('.tsz-got-n')).toHaveText('T-shirts collected: 2 of 3');
    await expect(chip()).toHaveClass(/tsz-got/);
    // a phone: the opened row has a T-shirt collected button beside the size
    await page.setViewportSize({ width: 390, height: 844 });
    const row = page.locator('#tab-satride .sr2-row[data-id="q2"]');
    await row.locator('.sr2-nm').click();
    const btn = row.locator('.tsz-gotb');
    await expect(btn).toHaveText('T-shirt collected');
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await btn.click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).toEqual({ p_session: SAT, p_customer: 'c2', p_got: false });
    await expect(page.locator('#tab-satride .sr2-row[data-id="q2"] .tsz-gotb')).toHaveAttribute('aria-pressed', 'false');
    // the size pop-up carries the same switch
    await page.locator('#tab-satride .sr2-row[data-id="q2"] .tsz-rowb').click();
    const pop = page.locator('#confirm-modal .tsz-pop');
    await expect(pop.locator('.tsz-pop-got')).toHaveAttribute('aria-pressed', 'false');
    await pop.locator('.tsz-pop-got').click();
    await expect.poll(() => sent.length).toBe(3);
    expect(sent[2]).toEqual({ p_session: SAT, p_customer: 'c2', p_got: true });
    await expect(pop.locator('.tsz-pop-got')).toHaveAttribute('aria-pressed', 'true');
  });

  test('the Saturday ride section counts the sizes, lists who has none by first name, and staff set one', async ({ page }) => {
    await boot(page);
    const sent = rpcBodies(page, 'staff_set_shirt');
    await page.evaluate(`S.staffRole='admin';S._sr2Sub='list';setStaffTab('satride')`);
    const card = page.locator('#tab-satride .sr2-card-tsz');
    await expect(card).toBeVisible();
    await expect(card.locator('.tsz-n')).toHaveText(['XS 0', 'S 0', 'M 1', 'L 0', 'XL 1', '2XL 0']);
    const nil = card.locator('.tsz-nilb');
    await expect(nil).toHaveText('No size yet: 1');
    await nil.click();
    await expect(card.locator('.tsz-nil-list li')).toHaveCount(1);
    await expect(card.locator('.tsz-nil-list li')).toContainText('Omar');
    await expect(card.locator('.tsz-nil-list li')).not.toContainText('Aziz');
    await card.locator('.tsz-nil-list button').click();
    const pop = page.locator('#confirm-modal .tsz-pop');
    await expect(pop).toBeVisible();
    await pop.locator('.tsz-b', { hasText: /^L$/ }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ p_customer: 'c2', p_size: 'L' });
    await expect(pop).toHaveCount(0);
  });

  test('Bookings: the pencil beside the chip opens the size pop-up, and staff change the size there', async ({ page }) => {
    await boot(page);
    const sent = rpcBodies(page, 'staff_set_shirt'), got = rpcBodies(page, 'staff_set_shirt_got');
    await page.evaluate(`S.staffRole='admin';S.queueView='bookings';S.sfSession='${SAT}';S._sfPicked=true;S.sfStatus='all';S.sfShowFinished=true;setStaffTab('queue');renderStaffQueue()`);
    const ed = page.locator('#tab-queue .queue-table tbody tr[data-id="q1"] .tsz-edb');
    await expect(ed).toHaveAttribute('aria-label', 'Change T-shirt size · #1 Sara Haddad');
    // the keyboard's focus shows on it as on the chip beside it (full review 2026-12-25 css-1#4)
    await page.keyboard.press('Tab');
    await ed.focus();
    expect(await ed.evaluate((e) => getComputedStyle(e).outline)).toMatch(/solid 2px$|^2px solid /);
    await ed.click();
    const pop = page.locator('#confirm-modal .tsz-pop');
    await expect(pop).toBeVisible();
    await expect(pop.locator('.tsz-b.active')).toHaveText('M');
    // the read after the save answers what the server now holds
    await page.route(/\/rpc\/staff_shirt_sizes/, (r) => r.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify([{ c: 'c1', s: 'L' }, { c: 'c2', s: null }, { c: 'c3', s: 'XL', g: true }]) }));
    await pop.locator('.tsz-b', { hasText: /^L$/ }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ p_customer: 'c1', p_size: 'L' });
    await expect(pop).toHaveCount(0);
    await expect(page.locator('#tab-queue .queue-table tbody tr[data-id="q1"] .tsz-chip')).toHaveText('Shirt L');
    expect(got).toHaveLength(0); // the pencil does not mark the shirt collected
  });

  test('the Saturday ride section\'s row has the pencil too', async ({ page }) => {
    await boot(page);
    await page.evaluate(`S.staffRole='admin';S._sr2Sub='list';setStaffTab('satride')`);
    await page.locator('#tab-satride .sr2-row[data-id="q3"] .sr2-l2 .tsz-edb').click();
    await expect(page.locator('#confirm-modal .tsz-pop .tsz-b.active')).toHaveText('XL');
  });

  test('the T-shirt report: given by size, and who checked in with no T-shirt yet', async ({ page }) => {
    await boot(page, true, { c1: 'active', c3: 'done' });
    await page.evaluate(`S.staffRole='admin';S.sfSession='${SAT}';showPrintReportOptions()`);
    await page.evaluate(`(() => { window.__tsr = ''; S._rxTap=(h)=>{window.__tsr = h;return true;}; })()`);
    await page.locator('#print-opts-modal .rpt-tsz').click();
    await page.waitForFunction(`!!window.__tsr`);
    await page.setContent(await page.evaluate('window.__tsr') as string);
    await expect(page.locator('.total-item')).toHaveText([/^1\s*Given$/, /^2\s*Checked in$/, /^1\s*Checked in, no T-shirt yet$/, /^3\s*Booked$/]);
    const bySize = page.locator('table').nth(0).locator('tbody tr');
    await expect(bySize).toHaveCount(8); // six sizes, Not set, Total
    await expect(bySize.nth(2)).toHaveText(/M\s*1\s*0\s*1/);
    await expect(bySize.nth(4)).toHaveText(/XL\s*1\s*1\s*0/);
    await expect(bySize.nth(6)).toHaveText(/Not set\s*1\s*0\s*1/);
    const miss = page.locator('table').nth(1).locator('tbody tr');
    await expect(miss).toHaveCount(1);
    await expect(miss).toContainText('Sara Haddad');
    await expect(miss).toContainText('M');
    const given = page.locator('table').nth(2).locator('tbody tr');
    await expect(given).toHaveCount(1);
    await expect(given).toContainText('Lina Farouk');
    await expect(given).toContainText('XL');
  });

  test('no T-shirt report on a ride that does not ask', async ({ page }) => {
    await boot(page, false);
    await page.evaluate(`S.staffRole='admin';S.sfSession='${SAT}';showPrintReportOptions()`);
    await expect(page.locator('#print-opts-modal .rpt-bf')).toBeVisible();
    await expect(page.locator('#print-opts-modal .rpt-tsz')).toHaveCount(0);
  });

  // Full review 2026-12-22 (app11-2): the booking row carries the mark between devices; one that disagrees with the
  // read asks for the sizes again, once.
  test('a booking row marked on another device reads the sizes again, once', async ({ page }) => {
    const asked = rpcBodies(page, 'staff_shirt_sizes');
    await boot(page);
    await page.evaluate(`S.staffRole='admin';S.queueView='bookings';S.sfSession='${SAT}';S._sfPicked=true;S.sfStatus='all';S.sfShowFinished=true;setStaffTab('queue');renderStaffQueue()`);
    const chip = page.locator('#tab-queue .queue-table tbody tr[data-id="q1"] .tsz-chip');
    await expect(chip).toHaveText('Shirt M');
    const n0 = asked.length;
    // the other phone's tap arrives on the row; the server now answers collected
    await page.route(/\/rpc\/staff_shirt_sizes/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ c: 'c1', s: 'M', g: true }, { c: 'c2', s: null }, { c: 'c3', s: 'XL', g: true }]) }));
    await page.evaluate(`_qGet('q1').shirtGot=true;renderStaffQueue()`);
    await expect(chip).toHaveText('Shirt M Collected');
    await page.evaluate(`renderStaffQueue();renderStaffQueue()`);
    await page.waitForTimeout(300);
    expect(asked.length - n0).toBeLessThanOrEqual(1);
    // a tap made while a read is on its way is not undone by its older answer
    await page.unroute(/\/rpc\/staff_shirt_sizes/);
    await page.route(/\/rpc\/staff_shirt_sizes/, async (r) => { await new Promise((ok) => setTimeout(ok, 400)); await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ c: 'c1', s: 'M', g: true }, { c: 'c2', s: null }, { c: 'c3', s: 'XL', g: true }]) }); });
    await page.evaluate(`_tszSOf('${SAT}',true)`);
    await chip.click();
    await expect(chip).not.toHaveClass(/tsz-got/);
    await page.waitForTimeout(700);
    await expect(chip).not.toHaveClass(/tsz-got/);
  });

  test('a ride that does not ask has no card and no chips, and reads no sizes', async ({ page }) => {
    const asked = rpcBodies(page, 'staff_shirt_sizes');
    await boot(page, false);
    await page.evaluate(`S.staffRole='admin';S._sr2Sub='list';setStaffTab('satride')`);
    await expect(page.locator('#tab-satride .sr2')).toBeVisible();
    await expect(page.locator('#tab-satride .sr2-card-tsz')).toHaveCount(0);
    await expect(page.locator('#tab-satride .tsz-chip')).toHaveCount(0);
    expect(asked).toHaveLength(0);
  });
});
