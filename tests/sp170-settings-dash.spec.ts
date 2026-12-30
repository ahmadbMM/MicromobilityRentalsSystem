import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Settings > Business in groups with a search, the Dashboard in each job's order, and what a setting or a price was before
// it was changed (2026-12-31, migration 20261231170600). All Supabase traffic is stubbed.

const NOW = new Date().toISOString();
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
async function staff(page: Page, fx: Record<string, unknown> = {}, lang = 'en') {
  await stubSupabase(page, {
    sessions: [{ id: TODAY, session_date: TODAY, day: 'Friday', status: 'open', capacity: 40, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":40}' }],
    queue_entries: [{ id: 'e1', session_id: TODAY, session_day: 'Friday', session_date: TODAY, queue_num: 1, name: 'Amal Saad', phone: '0550000001', type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 75, registered_at: `${TODAY}T08:00:00Z` }],
    bikes: [], staff_options: [], ...fx });
  await page.addInitScript((l) => { try { localStorage.setItem('cq_lang', l); } catch { /* storage off */ } }, lang);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
}
const business = (page: Page) => page.evaluate(`S._staffAuthed=true;S.staffOptions={biz:{}};_listOk.opts=true;_bizFromOpts();setStaffTab('settings');setSettingsView('business')`);

test.describe('@staff:settings business settings in groups', () => {
  test('every card is on the page once, under a group, and a card no group names is shown at the end', async ({ page }) => {
    await staff(page);
    await business(page);
    const r = await page.evaluate(`(()=>{const el=document.getElementById('tab-settings'),box=document.createElement('div');box.innerHTML=_bizCardsHtml();
      const want=[...box.querySelector('.set-grid').children].map(_bzgId).sort(),got=[...el.querySelectorAll('.bzg-sec .set-grid>*')].map(_bzgId).sort();
      return{want,got,groups:[...el.querySelectorAll('.bzg-sec')].map(x=>x.getAttribute('data-bzg'))};})()`) as { want: string[]; got: string[]; groups: string[] };
    expect(r.got).toEqual(r.want);
    expect(r.groups).toEqual(['money', 'book', 'wait', 'bikes', 'team', 'privacy']); // nothing left over
    // a card from elsewhere that no table names
    await page.evaluate(`BIZ_CARDS.push(['zz_new','tabDashboard','',[['zz_new_v','anRiders','n',0,9]]]);renderSettings()`);
    const last = page.locator('#tab-settings .bzg-sec').last();
    await expect(last).toHaveAttribute('data-bzg', 'other');
    await expect(last.locator('[data-biz-card="zz_new"]')).toBeVisible();
  });

  test('the search leaves the matching cards, a group shows its own, and a value typed and not saved stays', async ({ page }) => {
    await staff(page);
    await business(page);
    const el = page.locator('#tab-settings');
    await el.locator('#biz-group_ride_max').fill('4');
    await el.locator('#bzg-q').fill('VAT');
    await expect(el.locator('#biz-vat_pct')).toBeVisible();
    await expect(el.locator('#biz-group_ride_max')).toBeHidden();
    await el.locator('#bzg-q').fill('zzqqxx');
    await expect(el.locator('#bzg-none')).toBeVisible();
    await el.locator('[data-bzg-b="book"]').click();
    await expect(el.locator('#bzg-q')).toHaveValue('');
    await expect(el.locator('.bzg-sec:visible')).toHaveCount(1);
    await expect(el.locator('#biz-group_ride_max')).toHaveValue('4');
    await expect(el.locator('[data-bzg-b="book"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('a card nobody has filled in is marked, and the mark goes once it is', async ({ page }) => {
    await staff(page);
    await business(page);
    const costs = page.locator('#tab-settings [data-biz-card="costs"]');
    await expect(costs.locator('.bzg-chip')).toHaveCount(1);
    await expect(page.locator('#tab-settings [data-biz-card="limits"] .bzg-chip')).toHaveCount(0); // it has built-in values
    await page.locator('#bzg-new').click();
    await expect(costs).toBeVisible();
    await expect(page.locator('#biz-group_ride_max')).toBeHidden();
    await page.evaluate(`S.staffOptions={biz:{cost_kinds:['Marshals']}};_listOk.opts=true;_bizFromOpts();renderSettings()`);
    await expect(costs.locator('.bzg-chip')).toHaveCount(0);
  });

  test('Ctrl K finds one setting and opens it', async ({ page }) => {
    await staff(page);
    await page.evaluate(`S._staffAuthed=true;setStaffTab('dashboard')`);
    const go = await page.evaluate(`(_bzgCmds().find(x=>x.go[3]==='group_ride_max')||{}).go`);
    expect(go).toEqual(['_n6tCmd', 'biz', 'limits', 'group_ride_max']);
    await page.evaluate(`_n6tCmd('biz','limits','group_ride_max')`);
    await expect(page.locator('#biz-group_ride_max')).toBeFocused();
  });

  test('somebody who is not an admin reads the groups and saves nothing', async ({ page }) => {
    await staff(page);
    await page.evaluate(`setStaffRole('frontdesk');setStaffTab('settings');setSettingsView('business')`);
    await expect(page.locator('#tab-settings .bzg-sec').first()).toBeVisible();
    await expect(page.locator('#tab-settings [id^="biz-save-"]')).toHaveCount(0);
  });

  test('in Arabic the groups, the search and the mark are Arabic, and an English word still finds a setting', async ({ page }) => {
    await staff(page, {}, 'ar');
    await business(page);
    await expect(page.locator('#bzg-h-money')).toHaveText(/[\u0600-\u06FF]/);
    await expect(page.locator('[data-biz-card="costs"] .bzg-chip')).toHaveText(/[\u0600-\u06FF]/);
    await page.locator('#bzg-q').fill('Costs');
    await expect(page.locator('[data-biz-card="costs"]')).toBeVisible();
  });
});

test.describe('@staff:shell the Dashboard in the order each job needs', () => {
  const order = (page: Page) => page.evaluate(`[...document.querySelectorAll('#tab-dashboard .dash-grid>*')].map(c=>c.classList.contains('dash-top')?'top':c.classList.contains('dash-hero')?'hero':c.classList.contains('dash-kpis')?'figs':c.getAttribute('data-dash'))`) as Promise<string[]>;
  const before = (l: string[], ...ids: string[]) => { const at = ids.map((i) => l.indexOf(i)); at.forEach((n, i) => expect(n, ids[i] + ' in ' + l.join()).toBeGreaterThanOrEqual(0)); expect(at).toEqual([...at].sort((a, b) => a - b)); };

  test('the owner opens on the week and the money, the desk on tonight', async ({ page }) => {
    await staff(page);
    await page.evaluate(`S._staffAuthed=true;setStaffTab('dashboard')`);
    const own = await order(page);
    before(own, 'week', 'figs', 'hero', 'sessions');
    await expect(page.locator('#tab-dashboard .dash-grid')).toHaveAttribute('data-job', 'owner');
    // the front desk has none until the owner gives it
    await page.evaluate(`setStaffRole('frontdesk');setStaffTab('dashboard')`);
    expect(await page.evaluate('S.staffTab')).toBe('queue');
    await page.evaluate(`S.staffOptions={biz:{dash_roles:['frontdesk']}};_listOk.opts=true;_bizFromOpts();setStaffTab('dashboard')`);
    expect(await page.evaluate('S.staffTab')).toBe('dashboard');
    before(await order(page), 'top', 'sessions', 'open');
    await expect(page.locator('#tab-dashboard .dash-grid')).toHaveAttribute('data-job', 'desk');
  });

  test('a card no order names is shown after the others, and one that is missing is skipped', async ({ page }) => {
    await staff(page);
    const l = await page.evaluate(`(()=>{const el=document.createElement('div');el.innerHTML='<div class="page-title">x</div><div class="dash-grid"><div data-dash="zz">z</div><div data-dash="sessions">s</div><div data-dash="week">w</div></div>';
      S.staffRole='admin';_dashOrder(el);return[...el.querySelector('.dash-grid').children].map(c=>c.getAttribute('data-dash'));})()`);
    expect(l).toEqual(['week', 'sessions', 'zz']);
  });

  test('in Arabic the order is the same', async ({ page }) => {
    await staff(page, {}, 'ar');
    await page.evaluate(`S._staffAuthed=true;setStaffTab('dashboard')`);
    before(await order(page), 'week', 'figs', 'hero');
  });
});

test.describe('@staff:history what a setting or a price was before', () => {
  const acts = [
    { id: 3, at: NOW, action: 'Business settings: group_ride_max: 2 -> 3', who: 'Spec Admin', user_id: null },
    { id: 2, at: NOW, action: 'Fare Road: 80 -> 90 (highest -, employee -)', who: 'Spec Admin', user_id: null },
    { id: 1, at: NOW, action: 'Business settings: rider_companies', who: 'Spec Admin', user_id: null },
  ];
  test('the Log says the value before and the value now, and only the name of an older line', async ({ page }) => {
    await staff(page, { staff_actions: acts });
    await page.evaluate(`S._staffAuthed=true;S.staffRole='admin';setStaffTab('history');S.histView='log';renderHistory()`);
    const tab = page.locator('#tab-history');
    await expect(tab).toContainText('80 to 90 SAR');
    await expect(tab).toContainText('2 to 3');
    await expect(tab).toContainText('Spec Admin');
    await expect(tab).not.toContainText('group_ride_max');
    await expect(tab).not.toContainText('rider_companies');
  });

  test('Changes has Settings and prices, which asks for the three tables', async ({ page }) => {
    await staff(page, { audit_log: [{ id: 9, at: NOW, actor: null, actor_email: null, tbl: 'staff_options', row_id: 'biz', op: 'UPDATE', changed: { items: { old: { group_ride_max: 2 }, new: { group_ride_max: 3 } } } }], 'rpc:staff_people': [] });
    const asked: string[] = [];
    page.on('request', (r) => { if (r.url().includes('/audit_log')) asked.push(decodeURIComponent(r.url())); });
    await page.evaluate(`S._staffAuthed=true;S.staffRole='admin';setStaffTab('history');S.histView='audit';renderHistory()`);
    const opt = page.locator('#tab-history option[value="settings"]');
    await expect(opt).toHaveText('Settings and prices');
    await expect(page.locator('#tab-history')).toContainText('2 to 3');
    await opt.evaluate((o) => { const s = (o as HTMLOptionElement).closest('select')!; s.value = 'settings'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await expect.poll(() => asked.some((u) => /tbl=in\.\(staff_options,ride_prices,places\)/.test(u))).toBe(true);
  });

  test('a change says its old and new value in Arabic', async ({ page }) => {
    await staff(page, { staff_actions: acts }, 'ar');
    await page.evaluate(`S._staffAuthed=true;S.staffRole='admin';setStaffTab('history');S.histView='log';renderHistory()`);
    await expect(page.locator('#tab-history')).toContainText(/80.*90/);
    await expect(page.locator('#tab-history')).not.toContainText('Business settings');
    await expect(page.locator('#tab-history')).not.toContainText('80 to 90');
  });
});
