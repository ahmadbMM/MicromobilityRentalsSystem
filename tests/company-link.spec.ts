import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, loadStaffHalf } from './helpers/supabase';

// A company's link (20261231171200): an employee gives a name, a height and a bike type, accepts the waiver and gets a code, with no
// account; the organiser sees how many have answered and nothing else; staff make the link and keep the companies. All data is made up.
const KEY = 'ab12cd34'.repeat(6), DAY = '2099-02-03', NOW = '2099-02-01T12:00:00+03:00';
const H = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
type Call = Record<string, unknown>;
async function rpc(page: Page, fn: string, ans: (b: Call) => { status?: number; body: unknown }) {
  const calls: Call[] = [];
  await page.route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H });
    const b = r.request().postDataJSON() || {}; calls.push(b); const a = ans(b);
    return r.fulfill({ status: a.status || 200, headers: H, body: JSON.stringify(a.body) });
  });
  return calls;
}
const when = { date: DAY, title: 'Company Day', title_ar: 'يوم الشركة', event: true, time: '18:00 - 20:00', place: 'JCC' };
const open = (o: object = {}) => ({ ok: true, open: true, kind: 'day', name: 'Sample Company', name_ar: null, logo: null, sessions: [{ id: 's1', ...when, bikes: true, closed_types: [], full: false }], mine: [], ...o });
async function visit(page: Page, hash: string, lang = 'en') {
  await page.clock.setFixedTime(new Date(NOW));
  await stubSupabase(page, {});
  await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }, lang);
  return () => page.goto('/#' + hash);
}
const box = (page: Page) => page.locator('.cpy-box');
const fill = async (page: Page) => {
  await page.locator('#cpy-first').fill('Lina'); await page.locator('#cpy-last').fill('Test'); await page.locator('#cpy-h').fill('168');
  await box(page).locator('.fx-opt').filter({ hasText: await page.evaluate(`typeLabel('Hybrid')`) as string }).click();
};

test.describe('@customer:reserve a company link', () => {
  for (const lang of ['en', 'ar']) {
    test(`an employee answers with no account and gets a code (${lang})`, async ({ page }) => {
      const go = await visit(page, 'co=' + KEY, lang);
      let mine: Call[] = [];
      const opened = await rpc(page, 'company_open', () => ({ body: open({ mine }) }));
      const booked = await rpc(page, 'company_book', (b) => {
        mine = [{ ref: b.p_ref, code: 'MMC-12-abc123', no: 12, name: b.p_name, height: b.p_height, type: b.p_type, status: 'waiting', session: 's1', ...when }];
        return { body: { ok: true, mine: mine[0] } };
      });
      await go();
      await expect(page.locator('#cpy-first')).toBeVisible();
      expect(page.url()).not.toContain(KEY);
      await expect(box(page)).toContainText('Sample Company');
      await fill(page);
      const send = box(page).locator('button[type="submit"]');
      await expect(send).toBeDisabled(); // the waiver first
      await box(page).locator('.wg-cb').check();
      await expect(page.locator('#cpy-first')).toHaveValue('Lina'); // the tick keeps what was typed
      await send.click();
      await expect(box(page).locator('.cpy-tk')).toContainText('Lina Test');
      await expect(box(page).locator('.cpy-tk')).toContainText('12');
      expect(booked).toHaveLength(1);
      expect(booked[0]).toMatchObject({ p_key: KEY, p_session: 's1', p_name: 'Lina Test', p_height: 168, p_type: 'Hybrid' });
      expect(booked[0].p_waiver).toBeTruthy();
      expect(booked[0].p_ref).toMatch(/^[0-9a-f]{32}$/);
      expect((opened.at(-1)!.p_refs as string[])).toContain(booked[0].p_ref); // the same phone finds it again
      expect(await page.evaluate(`localStorage.getItem('cq_co')`)).not.toContain('Lina');
      expect(await page.evaluate('document.documentElement.scrollWidth-innerWidth')).toBeLessThanOrEqual(0);
      if (lang === 'ar') await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    });
  }

  test('a missing height is said and nothing is sent; a type that ran out is said too', async ({ page }) => {
    const go = await visit(page, 'co=' + KEY);
    await rpc(page, 'company_open', () => ({ body: open() }));
    const booked = await rpc(page, 'company_book', () => ({ body: { ok: false, error: 'type_full', type: 'Hybrid' } }));
    await go(); await fill(page); await page.locator('#cpy-h').fill(''); await box(page).locator('.wg-cb').check();
    await box(page).locator('button[type="submit"]').click();
    await expect(box(page).locator('.err')).toHaveCount(1); await expect(page.locator('#cpy-h')).toBeFocused();
    expect(booked).toHaveLength(0);
    await page.locator('#cpy-h').fill('168'); await box(page).locator('button[type="submit"]').click();
    await expect(box(page)).toContainText(await page.evaluate(`t('errTypeFull')`) as string);
  });

  test('while new bookings are paused the page says why, in the words staff wrote', async ({ page }) => {
    const go = await visit(page, 'co=' + KEY);
    await rpc(page, 'company_open', () => ({ body: open() }));
    await rpc(page, 'company_book', () => ({ status: 400, body: { code: 'P0001', message: 'BOOKINGS_STOPPED', details: '2099-02-01T20:30:00Z', hint: JSON.stringify({ en: 'The circuit is closed tonight.', ar: '' }) } }));
    await go(); await fill(page); await box(page).locator('.wg-cb').check();
    await box(page).locator('button[type="submit"]').click();
    await expect(box(page).locator('.pg-net')).toHaveText('The circuit is closed tonight. New bookings are paused until today · 11:30 PM.');
  });

  test('a full day and a closed link take nobody', async ({ page }) => {
    const go = await visit(page, 'co=' + KEY);
    let ans: object = open({ sessions: [{ id: 's1', ...when, bikes: true, closed_types: [], full: true }] });
    await rpc(page, 'company_open', () => ({ body: ans }));
    await go();
    await expect(box(page).locator('#cpy-title')).toHaveText(await page.evaluate(`t('bkcWlFull')`) as string);
    await expect(page.locator('#cpy-first')).toHaveCount(0);
    ans = open({ open: false, sessions: [] });
    await page.evaluate(`_cpyOpen('co${KEY}')`);
    await expect(box(page).locator('#cpy-title')).toHaveText(await page.evaluate(`t('mtEnded')`) as string);
    await expect(page.locator('#cpy-first')).toHaveCount(0);
  });

  test('the organiser sees how many have answered, never who', async ({ page }) => {
    const go = await visit(page, 'cn=' + KEY, 'ar');
    const calls = await rpc(page, 'company_count', () => ({ body: { ok: true, name: 'Sample Company', name_ar: null, logo: null, answered: 14, ...when } }));
    await go();
    await expect(box(page).locator('.cpy-n')).toHaveText('14');
    expect(calls[0]).toEqual({ p_key: KEY });
    await expect(box(page).locator('.cpy-tk')).toHaveCount(0);
  });
});

const sess = { id: 's1', day: 'Tuesday', session_date: DAY, capacity: 40, status: 'open', created_at: 1, event_kind: 'community', ride_kind: 'event', title: 'Company Day', bike_slots: '{"_time":"18:00 - 20:00","_total":40}' };
const night = { id: 'n1', day: 'Wednesday', session_date: '2099-02-04', capacity: 40, status: 'open', created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":40}' };
async function staff(page: Page, lang = 'en') {
  await page.clock.setFixedTime(new Date(NOW));
  await stubSupabase(page, { sessions: [sess, night], queue_entries: [], bikes: [], customers: [] });
  await unlockStaff(page);
  await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); const w = window as unknown as { __c: string[] }; w.__c = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x: string) => { w.__c.push(x); } } }); }, lang);
  await page.goto('/'); await waitForSb(page); await page.waitForFunction('S.dataLoaded'); await loadStaffHalf(page);
}

test('@staff:sessions a day gets its link, says how many have answered, and closes', async ({ page }) => {
  await staff(page);
  let co: Call | null = null;
  const calls = await rpc(page, 'staff_company_day', (b) => {
    const p = b.p as Call | undefined;
    if (p) co = { id: 'c1', kind: 'day', name: p.name, key: KEY, org_key: 'ef56'.repeat(12), open: p.open ?? co?.open ?? true, ask_bikes: true, max_places: 30 };
    return { body: co ? { ok: true, can: true, full: false, company: co, answered: 3, bikes: [{ type: 'Hybrid', size: 'M', n: 2 }, { type: 'Road', size: 'L', n: 1 }] } : { ok: true, can: true } };
  });
  await page.evaluate(`setStaffTab('sessions')`);
  await page.waitForFunction(`typeof _cpyDay==='function'`);
  await page.evaluate(`_cpyDay('s1')`);
  const d = page.locator('#confirm-modal');
  await page.locator('#cpy-dgo').click();
  await expect(d.locator('#ws-dlg-err, .field-err, [role="alert"]').first()).not.toBeEmpty(); // no name, no link
  await page.locator('#cpy-dn').fill('Sample Company'); await page.locator('#cpy-dm').fill('30');
  await page.locator('#cpy-dgo').click();
  await expect(d.locator('.cpy-sum').first()).toContainText('3');
  expect(calls.at(-1)).toMatchObject({ p_session: 's1', p: { name: 'Sample Company' } });
  await d.locator('.cpy-lnk button').first().click(); await d.locator('.cpy-lnk button').nth(1).click();
  await expect.poll(() => page.evaluate('window.__c.length')).toBe(2);
  const links = await page.evaluate('window.__c') as string[];
  expect(links[0]).toMatch(new RegExp(`/#co=${KEY}$`)); expect(links[1]).toMatch(/\/#cn=(ef56){12}$/);
  await d.locator('.btn-secondary', { hasText: await page.evaluate(`t('cpyClose')`) as string }).click();
  await expect.poll(() => (calls.at(-1)!.p as Call)?.open).toBe(false);
  await expect(d.locator('.cpy-lnk')).toHaveCount(1); // the organiser's page stays, the employees' link is gone
});

test('@staff:settings a company is added with its price and nights, and its month opens as a bill', async ({ page }) => {
  await staff(page);
  let list: Call[] = [];
  await rpc(page, 'staff_companies', () => ({ body: list }));
  const saved = await rpc(page, 'staff_company_save', (b) => { const p = b.p as Call; list = [{ id: 'c9', name: p.name, name_ar: null, logo: null, price: p.price, all_nights: p.all_nights, nights: p.nights, open: true, key: KEY }]; return { body: { ok: true, id: 'c9' } }; });
  const billed = await rpc(page, 'staff_company_bill', () => ({ body: { no_company: 0, companies: [{ name: 'Sample Company', rides: 1, total: 40, by_fare: [{ type: 'Road', fare: 40, n: 1 }], rows: [{ session_id: '2099-02-04', name: 'Lina Test', type: 'Road', fare: 40 }] }] } }));
  await page.evaluate(`S.setView='companies';setStaffTab('settings');S.setView='companies';renderSettings()`);
  await page.locator('#cpy-add').click();
  await page.locator('#cpy-save').click();
  await expect(page.locator('#cpy-name-err')).toBeVisible();
  await page.locator('#cpy-name').fill('Sample Company'); await page.locator('#cpy-price').fill('abc'); await page.locator('#cpy-save').click();
  await expect(page.locator('#cpy-price-err')).toBeVisible(); expect(saved).toHaveLength(0);
  await page.locator('#cpy-price').fill('40');
  await page.locator('#cpy-pick').check(); await page.locator('.cpy-nights input').first().check();
  await page.locator('#cpy-save').click();
  const row = page.locator('.cpy-row');
  await expect(row).toContainText('Sample Company'); await expect(row).toContainText('40');
  expect(saved[0].p).toMatchObject({ name: 'Sample Company', price: '40', all_nights: false, nights: ['n1'], open: true });
  await row.locator('button').last().click(); await page.locator('#cpy-month').fill('2099-02');
  await page.locator('#cpy-bill-go').click();
  const bill = page.frameLocator('iframe').locator('body');
  await expect(bill).toContainText('Sample Company'); await expect(bill).toContainText('Lina Test');
  expect(billed).toEqual([{ p_id: 'c9', p_month: '2099-02' }]);
});

test('@staff:settings a database without the companies says so', async ({ page }) => {
  await staff(page);
  await rpc(page, 'staff_companies', () => ({ status: 404, body: { code: 'PGRST202', message: 'Could not find the function public.staff_companies' } }));
  await page.evaluate(`setStaffTab('settings');S.setView='companies';renderSettings()`);
  await expect(page.locator('#tab-settings .set-hint', { hasText: await page.evaluate(`t('dbPending')`) as string })).toBeVisible();
});
