import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// A race badge's time (the user, 2026-12-30: "allow customers to add their time when sharing their badge ... if they didnt
// have a time linked ask them that they have to link first ... ask customers if they wanted to show the time with the badge
// the same way you do with the name"). A results post names the badge its finishers get; my_badge_times (migration
// 20261230190000) answers, for each such badge, the account's linked time, that its ask waits, or that nothing is linked.
// The badge's pop-up shows the time; the share pop-up has a switch for it, off every time, beside the name's.
// All Supabase traffic is stubbed.

const RIDE = '2026-09-01';
const sessions = [{ id: RIDE, day: 'Tuesday', session_date: RIDE, capacity: 40, status: 'closed', created_at: 0, bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 40 }) }];
const queue_entries = [{ id: 'q1', session_id: RIDE, session_day: 'Tuesday', session_date: RIDE, queue_num: 2, name: 'Lina Haddad', phone: '0551112222', customer_id: 'c1', status: 'done', paid: true, type_preference: 'Road', price: 115 }];
const marshal = { slug: 'marshal', icon: 'shield', color: 'orange', name: 'Marshal', system: true, note: null, at: '2026-09-20T10:00:00Z' };
const race = { slug: 'harbour_10k', icon: 'flag', color: 'blue', name: 'Harbour 10K Finisher', system: false, note: null, at: '2026-09-21T10:00:00Z' };
const catalog = [{ id: 'bd_harbour_10k', slug: 'harbour_10k', name: 'Harbour 10K Finisher', icon: 'flag', color: 'blue', system: false, auto: false, description: 'Finish the Harbour 10K.' }];
const times = (status: string, t: string | null) => ({ ok: true, items: [{ slug: 'harbour_10k', rid: 7, event: 'Harbour 10K', event_ar: null, date: '2026-09-18', status, t }] });

async function rider(page: Page, fx: Fixtures = {}) {
  await stubSupabase(page, { sessions, customers: [], queue_entries, bikes: [], 'rpc:customer_my_badges': [marshal, race], 'rpc:badge_catalog': catalog, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Lina Haddad' });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`navigator.canShare=(d)=>!!(d&&d.files&&d.files.length);navigator.share=(d)=>{window._shared=d;return Promise.resolve();}`);
  await page.evaluate(`setCustTab('account','badges')`);
  await expect(page.locator('#tab-account .mr-badge', { hasText: 'Harbour 10K Finisher' })).toBeVisible();
}
const pop = (page: Page) => page.locator('#badge-pop');
const pic = (page: Page) => page.locator('#badge-pop #shr-img');
async function open(page: Page, name: string) {
  await page.locator('#tab-account .mr-badge', { hasText: name }).click();
  await expect(pop(page).locator('.badge-pop-nm')).toHaveText(name);
}
async function share(page: Page, name: string) {
  await open(page, name);
  await pop(page).locator('.badge-pop-shr button').click();
  await expect(pic(page)).toBeVisible();
}

test.describe('@customer:account a race badge and its time', () => {
  test('a linked result: the badge shows the time, and the picture carries it only by its switch', async ({ page }) => {
    await rider(page, { 'rpc:my_badge_times': times('linked', '52:13') });
    await open(page, 'Harbour 10K Finisher');
    await expect(pop(page).locator('.badge-pop-time')).toHaveText(/Your time\s*52:13/);
    await pop(page).locator('.badge-pop-shr button').click();
    await expect(pic(page)).toBeVisible();
    const sw = pop(page).locator('.shr-swt');
    await expect(sw).toContainText('Include my time');
    await expect(page.locator('#shr-tm')).not.toBeChecked();
    await expect(pic(page)).not.toHaveAttribute('alt', /52:13/);
    await sw.click();
    await expect(page.locator('#shr-tm')).toBeChecked();
    await expect(pic(page)).toHaveAttribute('alt', /^MicroMobility · Badge earned · Harbour 10K Finisher · 52:13 · /, { timeout: 20_000 }); // each picture is drawn anew: seconds on a busy machine
    await pop(page).locator('.shr-sw').click(); // and the name with it
    await expect(pic(page)).toHaveAttribute('alt', /^MicroMobility · Lina · Badge earned · Harbour 10K Finisher · 52:13 · /, { timeout: 20_000 });
    await expect(pop(page).locator('#shr-go')).toBeEnabled();
    await pop(page).locator('#shr-go').click();
    await expect.poll(() => page.evaluate('!!window._shared')).toBe(true);
    await sw.click();
    await expect(pic(page)).toHaveAttribute('alt', /^MicroMobility · Lina · Badge earned · Harbour 10K Finisher · 21 Sep/);
    await pop(page).getByRole('button', { name: 'Close' }).click();
    await share(page, 'Harbour 10K Finisher'); // off again the next time
    await expect(page.locator('#shr-tm')).not.toBeChecked();
    await expect(pic(page)).not.toHaveAttribute('alt', /52:13/);
    expect(await page.evaluate('document.documentElement.scrollWidth<=window.innerWidth')).toBe(true);
  });

  test('no result linked: the share pop-up asks for it first and leads to the race', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (r) => { if (r.url().includes('rider-results.js')) asked.push(r.url()); });
    await rider(page, { 'rpc:my_badge_times': times('none', null) });
    await open(page, 'Harbour 10K Finisher');
    await expect(pop(page).locator('.badge-pop-time')).toHaveCount(0);
    await pop(page).locator('.badge-pop-shr button').click();
    await expect(pic(page)).toBeVisible();
    await expect(pop(page).locator('.shr-swt')).toHaveCount(0);
    await expect(pop(page).locator('.shr-link')).toContainText('Link your result first to add your time.');
    await expect(pop(page).locator('#shr-go')).toBeEnabled(); // the badge is still shared without it
    await pop(page).getByRole('button', { name: 'Find my result' }).click();
    await expect(pop(page)).toHaveCount(0);
    await expect.poll(() => asked.length).toBeGreaterThan(0);
  });

  test('an ask that waits says so, and a badge with no race has neither', async ({ page }) => {
    await rider(page, { 'rpc:my_badge_times': times('claimed', null) });
    await share(page, 'Harbour 10K Finisher');
    await expect(pop(page).locator('.shr-link')).toHaveText('Your result is waiting for our team to confirm it.');
    await expect(pop(page).locator('.shr-swt')).toHaveCount(0);
    await expect(pop(page).getByRole('button', { name: 'Find my result' })).toHaveCount(0);
    await pop(page).getByRole('button', { name: 'Close' }).click();
    await share(page, 'Marshal');
    await expect(pop(page).locator('#shr-time')).toBeEmpty();
  });

  test('a database without the times: the badge is shared as before', async ({ page }) => {
    await rider(page, { 'rpc:my_badge_times': { __rpcError: { code: 'PGRST202', message: 'Could not find the function public.my_badge_times' } } });
    await open(page, 'Harbour 10K Finisher');
    await expect(pop(page).locator('.badge-pop-time')).toHaveCount(0);
    await pop(page).locator('.badge-pop-shr button').click();
    await expect(pic(page)).toBeVisible();
    await expect(pop(page).locator('#shr-time')).toBeEmpty();
    await expect(pop(page).locator('#shr-go')).toBeEnabled();
  });

  test('Arabic: the time keeps its order, and the words are Arabic', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await rider(page, { 'rpc:my_badge_times': times('linked', '1:02:33') });
    await page.locator('#tab-account .mr-badge').filter({ hasText: 'Harbour 10K Finisher' }).click();
    await expect(pop(page).locator('.badge-pop-time')).toContainText('وقتك');
    await expect(pop(page).locator('.badge-pop-time bdi')).toHaveText('1:02:33');
    await pop(page).locator('.badge-pop-shr button').click();
    await expect(pic(page)).toBeVisible();
    await expect(pop(page).locator('.shr-swt')).toContainText('إضافة وقتي');
    await pop(page).locator('.shr-swt').click();
    await expect(pic(page)).toHaveAttribute('alt', /1:02:33/);
  });
});
