import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The rider screens' type (the owner's picks, 2026-12-30): four real weights with lighter small text, Arabic and Urdu small
// text one step larger, and no text under 12px, the five tab names included.

const NOW = Date.parse('2026-12-11T14:30:00Z'); // Friday 11 December 2026, 17:30 in Riyadh
const jcc = (d: string, day: string) => ({ id: d, session_date: d, day, status: 'open', capacity: 40, spots: 40, created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":12}' });
const SESS = [jcc('2026-12-13', 'Sunday'), jcc('2026-12-17', 'Thursday')];
const BOOKED = { id: 'q1', session_id: '2026-12-17', session_day: 'Thursday', session_date: '2026-12-17', queue_num: 7, bike_type: 'Road', type_preference: 'Road', name: 'Spec Rider', phone: '0550000001',
  customer_id: 'c1', size: 'M', height: 168, status: 'waiting', paid: false, price: 75, registered_at: '2026-12-10T10:00:00Z', created_at: 5 };

async function rider(page: Page, lang = 'en', width = 390) {
  await page.setViewportSize({ width, height: 844 });
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: SESS, 'rpc:list_sessions': SESS, queue_entries: [BOOKED], bikes: [], customers: [], 'rpc:community_member': true });
  await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }, lang);
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/');
  await waitForSb(page);
  await page.locator(`html[lang="${lang}"]`).waitFor();
}
const css = (page: Page, sel: string, prop: string) => page.locator(sel).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
const px = async (page: Page, sel: string) => parseFloat(await css(page, sel, 'font-size'));
// every piece of text on the page: its size, its weight and where it is
const pieces = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#view-customer *, #cust-bottom-nav *, #topbar *')].filter((el) =>
  !(el instanceof SVGElement) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && el.getBoundingClientRect().height > 1)
  .map((el) => { const s = getComputedStyle(el); return { size: parseFloat(s.fontSize), weight: +s.fontWeight, at: el.tagName + '.' + String(el.className) }; }));

test.describe('@customer:look the type scale', () => {
  test('four weights: a title is 700, a small row name 400, and nothing asks for 800 or 900', async ({ page }) => {
    await rider(page);
    expect(await page.evaluate(`['body','label','strong','title'].map((n)=>getComputedStyle(document.body).getPropertyValue('--fw-'+n).trim())`)).toEqual(['400', '500', '600', '700']);
    await page.evaluate(`setCustTab('register')`);
    await expect(page.locator('#tab-register .page-title').first()).toHaveCSS('font-weight', '700');
    await page.evaluate(`setCustTab('account')`);
    await expect(page.locator('#tab-account .acc-row').first()).toBeVisible();
    await expect(page.locator('#tab-account .acc-row-t').first()).toHaveCSS('font-weight', '400');
    for (const tab of ['reserve', 'register', 'myrides', 'account']) {
      await page.evaluate(`setCustTab('${tab}')`);
      expect((await pieces(page)).filter((x) => x.weight > 700), tab).toEqual([]);
    }
  });
  test('small text is one step lighter: a reason in the Cancel pop-up 400, the button under it still 700', async ({ page }) => {
    await rider(page);
    await page.evaluate(`setCustTab('myrides');showCancelReasonModal('q1')`);
    await expect(page.locator('#cancel-reason-modal .cr-opt .cr-txt').first()).toHaveCSS('font-weight', '400');
    await expect(page.locator('#cancel-reason-modal .cr-go')).toHaveCSS('font-weight', '700');
  });
  test('what is typed into a field is regular, on the sign-in page too', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await stubSupabase(page, { sessions: SESS });
    await page.goto('/');
    await waitForSb(page);
    const f = page.locator('.auth-field input').first();
    await expect(f).toBeVisible();
    await expect(f).toHaveCSS('font-weight', '400');
  });
  for (const lang of ['en', 'ar', 'ur']) test(`no text under 12px, the five tab names at 12 (${lang})`, async ({ page }) => {
    await rider(page, lang);
    await expect(page.locator('#cust-bnav-grid')).toHaveClass(/bnav-5/);
    for (const tab of ['reserve', 'register', 'myrides', 'account']) {
      await page.evaluate(`setCustTab('${tab}')`);
      expect((await pieces(page)).filter((x) => x.size < 12), tab).toEqual([]);
    }
    for (const s of await page.locator('#cust-bnav-grid > button:visible span').all()) expect(await s.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBe(12);
  });
  test('Arabic and Urdu small text is one step larger; titles are not', async ({ page }) => {
    const read = async (lang: string) => { await rider(page, lang); return page.evaluate(() => { const d = document.createElement('i'); document.body.appendChild(d); const o = [12, 13, 14, 15, 17, 20].map((n) => { d.style.setProperty('font-size', `var(--fs-${n})`); return parseFloat(getComputedStyle(d).fontSize); }); d.remove(); return o; }); };
    expect(await read('en')).toEqual([12, 13, 14, 15, 17, 20]);
    expect(await read('ar')).toEqual([13, 14, 15, 16, 17, 20]);
    expect(await read('ur')).toEqual([13, 14, 15, 16, 17, 20]);
  });
  test('with the phone\'s text size raised the tab names stop at 14px and stay on the screen', async ({ page }) => {
    await rider(page, 'en', 360);
    await page.addStyleTag({ content: 'html{font-size:24px}' });
    await expect.poll(() => px(page, '#cust-bnav-grid > button:visible span')).toBe(14);
    const over = await page.locator('#cust-bnav-grid').evaluate((g) => [...g.children].filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth); }).length);
    expect(over).toBe(0);
  });
});
