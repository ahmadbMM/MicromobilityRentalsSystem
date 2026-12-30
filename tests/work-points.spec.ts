import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// Work points (the user, 2026-12-29): an hour volunteered or worked part time is a point on the linked rider account; 5 take
// 50% off a bike, 10 take 100% (migration 20261229230000). Redeemed on Account > Volunteering; the rule is Settings > Business.

const jcc = { id: 's0', day: 'Sunday', session_date: '2099-02-08', capacity: 9, status: 'open', created_at: 1, bike_slots: null, location: 'JCC', addons: null };
const wed = { id: 'sw', day: 'Wednesday', session_date: '2099-02-11', capacity: 9, status: 'open', created_at: 1, event_kind: 'community', ride_kind: 'wed', paid_ride: true, location: 'JCC' };
const pm = { ...wed, id: 'sp', ride_kind: 'petromin' };
const sat = { ...wed, id: 'sf', ride_kind: 'saturday', paid_ride: false };
const paint = { ...wed, id: 'st', ride_kind: 'paint', price: 130 };
const HALF = { code: 'WP-1A2B3C4D', pct: 50, points: 5, expires_at: '2099-12-05', used: false };
const LV = [{ points: 5, pct: 50 }, { points: 10, pct: 100 }];
const pts = (x: Record<string, unknown> = {}) => ({ on: true, pt: false, show: true, points: 7, levels: LV, until: '2099-01-28', codes: [], ...x });

async function boot(page: Page, wp: unknown, x: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions: [jcc, wed, pm, sat, paint], 'rpc:customer_work_points': wp, ...x });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05' });
  await page.goto('/');
  await waitForSb(page);
}
const volPage = (page: Page) => page.evaluate(`showView('customer');setCustTab('account');_accOpen('volunteer')`);
const step2 = (page: Page, type: string) =>
  page.evaluate(`showView('customer');setCustTab('register');S.selEvent='jcc';S.selSession='s0';S.regStep=2;S.regQty=2;S.regBikeTypes=['${type}','Hybrid'];renderRegister()`);

test.describe('@customer:account work points', () => {
  test('the page shows the points, and only a reward they reach can be redeemed', async ({ page }) => {
    const sent: unknown[] = [];
    page.on('request', (r) => { if (r.url().includes('/rpc/customer_work_redeem')) sent.push(r.postDataJSON()); });
    await boot(page, pts(), { 'rpc:customer_work_redeem': { ok: true, code: HALF.code, pct: 50, expires_at: HALF.expires_at } });
    await volPage(page);
    const card = page.locator('#acc-wp');
    await expect(card.locator('.wp-prog')).toContainText('Points: 7/10');
    await expect(card.locator('.wp-prog')).toContainText('100% off a bike');
    await expect(card.locator('progress')).toHaveJSProperty('position', 0.7);
    await expect(page.locator('#acc-v-volunteer')).toHaveText('Points: 7');
    const btn = card.locator('.wp-btns button');
    await expect(btn).toHaveText(['50% off a bike (points: 5)', '100% off a bike (points: 10)']);
    await expect(btn.nth(1)).toBeDisabled();
    await btn.first().click();
    await expect(page.locator('.chrome-dbody')).toContainText('Points used: 5');
    expect(sent).toHaveLength(0);
    await page.evaluate('_doConfirm()');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ p_id: 'c1', p_points: 5 });
  });

  test('a part-timer reads Work points as the page name; an open code is listed', async ({ page }) => {
    await boot(page, pts({ pt: true, points: 2, codes: [HALF] }));
    await volPage(page);
    await expect(page.locator('#acc-pg-volunteer-h')).toHaveText('Work points');
    await expect(page.locator('#acc-wp .fr-card')).toContainText('WP-1A2B3C4D');
  });

  test('Home shows the bar to the next discount, and Redeem once one is reached', async ({ page }) => {
    await boot(page, pts({ points: 2.5 }));
    await page.evaluate('showView("landing");renderLandingAvail()');
    const card = page.locator('#land-free-rides .fr-wp');
    await expect(card).toContainText('Points: 2.5/5');
    await expect(card).toContainText('50% off a bike');
    await expect(card.locator('progress')).toHaveJSProperty('position', 0.5);
    await expect(card.getByRole('button')).toHaveCount(0);
    await page.evaluate(`S._wp.v.points=12;_frRepaint()`);
    await expect(card).toContainText('Points: 12');
    await expect(card).toContainText('100% off a bike');
    await expect(card.locator('progress')).toHaveJSProperty('position', 1);
    await card.getByRole('button', { name: 'Redeem' }).click();
    await expect(page.locator('#acc-wp .wp-btns button')).toHaveCount(2);
  });

  test('nobody else sees it', async ({ page }) => {
    await boot(page, pts({ show: false, points: 0 }));
    await page.evaluate('showView("landing");renderLandingAvail()');
    await expect.poll(() => page.evaluate('!!(S._wp&&S._wp.v)')).toBe(true);
    await expect(page.locator('.fr-wp')).toHaveCount(0);
    await volPage(page);
    await expect.poll(() => page.evaluate('!!(S._wp&&S._wp.v)')).toBe(true);
    await expect(page.locator('#acc-wp .form-section')).toHaveCount(0);
    await expect(page.locator('#acc-r-volunteer')).toBeHidden();
  });
});

test.describe('@customer:reserve a work points code', () => {
  const x = { 'rpc:promo_lookup': { ok: true, code: HALF.code, kind: 'percent', value: 50, applies_to: null } };
  test('the bike step redeems it for rider 1 alone, and says no to Carbon', async ({ page }) => {
    await boot(page, pts({ codes: [HALF] }), x);
    await page.evaluate('showView("landing");renderLandingAvail()');
    await expect(page.locator('#land-free-rides .fr-card:not(.fr-wp)')).toContainText('50% off a bike');
    await step2(page, 'Road Carbon');
    const box = page.locator('#bld-redeem .fr-card');
    await expect(box).toContainText('not on Carbon');
    await expect(box.locator('.fr-go')).toHaveCount(0);
    await step2(page, 'Road');
    await box.locator('.fr-go').click();
    await expect.poll(() => page.evaluate('S.promoApplied&&S.promoApplied.one')).toBe(true);
    const r = await page.evaluate(`(()=>{const f=priceForType('Road'),es=[{price:f,typePreference:'Road'},{price:f,typePreference:'Road'}];_applyPromoToEntries(es);return[f,es[0].price,es[1].price,_codeKindOf('wp-1a2b3c4d')]})()`) as [number, number, number, string];
    expect(r).toEqual([r[0], r[0] / 2, r[0], 'wp']);
  });

  test('open sports days, Petromin and Wednesday rides take it; a free ride and a seat do not', async ({ page }) => {
    await boot(page, pts({ codes: [HALF] }), x);
    expect(await page.evaluate(`['s0','sw','sp','sf','st'].map(i=>_wpSessOk(_sessDisp(i)))`)).toEqual([true, true, true, false, false]);
  });
});

test.describe('@staff:settings the Work points card', () => {
  test('admins change the rule', async ({ page }) => {
    const sent: { p_patch?: Record<string, unknown> }[] = [];
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_set_biz')) sent.push(r.postDataJSON()); });
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], staff_options: [], 'rpc:staff_set_biz': {} });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`S._staffAuthed=true;setStaffTab('settings');setSettingsView('business')`);
    const c = page.locator('[data-biz-card="workpts"]');
    await expect(c.locator('#biz-work_on')).toBeChecked();
    await expect(c.locator('#biz-work_half_h')).toHaveAttribute('placeholder', '5');
    await expect(c.locator('#biz-work_from')).toHaveValue('2026-12-29');
    await c.locator('#biz-work_half_h').fill('6');
    await c.locator('#biz-work_from').fill('2027-01-01');
    await c.locator('#biz-save-workpts').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].p_patch).toEqual({ work_on: null, work_half_h: 6, work_half_pct: null, work_full_h: null, work_full_pct: null, work_days: null, work_from: '2027-01-01' });
  });
});
