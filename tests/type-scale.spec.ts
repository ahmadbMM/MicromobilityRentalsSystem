import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The rider screens' type (the owner's picks, 2026-12-30): four real weights with lighter small text, Arabic and Urdu small
// text one step larger, and no text under 12px, the five tab names included.

const NOW = Date.parse('2026-12-11T14:30:00Z'); // Friday 11 December 2026, 17:30 in Riyadh
const jcc = (d: string, day: string) => ({ id: d, session_date: d, day, status: 'open', capacity: 40, spots: 40, created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":12}' });
const com = (id: string, day: string, kind: string, tm: string) => ({ id, session_date: id.slice(0, 10), day, status: 'open', capacity: 40, spots: 40, created_at: 1, event_kind: 'community', ride_kind: kind, needs_approval: false, bike_slots: JSON.stringify({ _time: tm }) });
const SESS = [jcc('2026-12-13', 'Sunday'), jcc('2026-12-17', 'Thursday'), com('2026-12-19-sat', 'Saturday', 'saturday', '06:00 - 06:30'), com('2026-12-16-wed', 'Wednesday', 'wed', '18:30 - 19:00')];
const FEED = { ok: true, today: '2026-12-11', me: { kind: 'level', levels: [1, 2, 3], target: 2, chosen: true, n: 1, ends_on: '2026-12-31', sats: 4 }, club: null, goals: [], numbers: null, post: null, announce: [], volunteer: null, birthday: false, awarded: [], year: null };
const BOOKED = { id: 'q1', session_id: '2026-12-17', session_day: 'Thursday', session_date: '2026-12-17', queue_num: 7, bike_type: 'Road', type_preference: 'Road', name: 'Spec Rider', phone: '0550000001',
  customer_id: 'c1', size: 'M', height: 168, status: 'waiting', paid: false, price: 75, registered_at: '2026-12-10T10:00:00Z', created_at: 5 };

async function rider(page: Page, lang = 'en', width = 390) {
  await page.setViewportSize({ width, height: 844 });
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: SESS, 'rpc:list_sessions': SESS, queue_entries: [BOOKED], bikes: [], customers: [], 'rpc:community_member': true, 'rpc:hub_feed': FEED });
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
    await page.evaluate(`setCustTab('myrides');showCancelReasonModal('q1',1)`);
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
  for (const [lang, w] of [['en', 1280], ['fr', 700], ['ru', 700], ['en', 390], ['en', 320], ['fr', 320], ['ar', 320]] as [string, number][]) test(`the T100 timer's labels on Home are 12px or more and stay inside their cells (${lang}, ${w})`, async ({ page }) => {
    await rider(page, lang, w);
    await page.evaluate(`_t1PubSet({on:false,cd:true,at:'2027-04-23T00:00:00+03:00'})`);
    await expect(page.locator('.t1-hero .t1-cd-c span').first()).toBeVisible();
    await page.evaluate(`document.fonts.ready`);
    const got = await page.locator('.t1-hero .t1-cd-c').evaluateAll((cs) => cs.map((c) => { const s = c.querySelector('span')!, r = document.createRange(); r.selectNodeContents(s); const a = r.getBoundingClientRect(), b = c.getBoundingClientRect(); return { size: parseFloat(getComputedStyle(s).fontSize), room: Math.min(a.left - b.left, b.right - a.right) }; }));
    for (const g of got) { expect(g.size).toBeGreaterThanOrEqual(12); expect(g.room).toBeGreaterThanOrEqual(1); }
  });
  for (const [lang, w] of [['en', 390], ['en', 360], ['fr', 320], ['ru', 390], ['ar', 320]] as [string, number][]) test(`the words on the Saturday drawing are 12px or more on the screen and never meet (${lang}, ${w})`, async ({ page }) => {
    await rider(page, lang, w);
    await page.evaluate(`selectEvent('community');showSessInfo('2026-12-19-sat')`);
    await expect(page.locator('svg.sr-route')).toBeVisible();
    await expect(async () => { // the pop-up grows as it opens
      const got = await page.locator('svg.sr-route').evaluate((s) => { const k = s.getBoundingClientRect().width / 320; return [...s.querySelectorAll('text')].map((t) => { const r = t.getBoundingClientRect(); return { px: parseFloat(getComputedStyle(t).fontSize) * k, l: r.left, r: r.right, t: r.top + 3, b: r.bottom - 3 }; }); });
      expect(got).toHaveLength(5);
      for (const g of got) { expect(g.px).toBeGreaterThanOrEqual(12); expect(g.l).toBeGreaterThanOrEqual(0); expect(g.r).toBeLessThanOrEqual(w); }
      expect(got.some((a, i) => got.some((b, k) => k > i && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b))).toBe(false);
    }).toPass({ timeout: 15000 });
  });
  for (const [lang, w] of [['en', 481], ['en', 641], ['en', 1440], ['ar', 1440]] as [string, number][]) test(`on a wider screen the Saturday drawing's words are 12px or more and no larger than a small heading (${lang}, ${w})`, async ({ page }) => {
    await rider(page, lang, w);
    await page.evaluate(`selectEvent('community');showSessInfo('2026-12-19-sat')`);
    await expect(page.locator('svg.sr-route')).toBeVisible();
    await expect(async () => {
      const got = await page.locator('svg.sr-route').evaluate((s) => [...s.querySelectorAll('text')].map((t) => parseFloat(getComputedStyle(t).fontSize) * s.getBoundingClientRect().width / 320));
      expect(got).toHaveLength(5);
      for (const g of got) { expect(g).toBeGreaterThanOrEqual(12); expect(g).toBeLessThanOrEqual(16); }
    }).toPass({ timeout: 15000 });
  });
  for (const [lang, w] of [['en', 320], ['en', 360], ['en', 390], ['ar', 320], ['ar', 360]] as [string, number][]) test(`the turn numbers on a route's page are 12px or more on the screen, each inside its circle (${lang}, ${w})`, async ({ page }) => {
    await rider(page, lang, w);
    const turns = Array.from({ length: 10 }, (_, i) => ({ km: 1 + i * 1.4, en: 'Turn ' + (i + 1), ar: '' })); // the tenth has two digits
    const rows: Record<string, unknown> = {
      'routes.routes.items': [{ slug: { en: 'north-loop' }, name: { en: 'North loop' }, km: 14 }],
      'route.track.north_2d_loop': { v: 1, pts: [[21.6, 39.1], [21.62, 39.1], [21.64, 39.105], [21.66, 39.11], [21.7, 39.11], [21.72, 39.1]], turns },
    };
    await page.route('**://*.supabase.co/rest/v1/site_content*', async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const k = new URL(route.request().url()).searchParams.get('key') || '', out = Object.keys(rows).filter((x) => k.includes(x)).map((key) => ({ key, value: rows[key] }));
      return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json', 'content-range': `0-${out.length}/${out.length}` }, body: JSON.stringify(out) });
    });
    await page.evaluate(`_rtOpen('north-loop')`);
    await expect(page.locator('svg.rtp-map text')).toHaveCount(10);
    await expect(async () => { // the pop-up grows as it opens
      const got = await page.locator('svg.rtp-map').evaluate((s) => { const b = s.getBoundingClientRect(), v = (s as SVGSVGElement).viewBox.baseVal, k = Math.min(b.width / v.width, b.height / v.height); return [...s.querySelectorAll('text')].map((t) => { const r = t.getBoundingClientRect(), c = t.previousElementSibling!.getBoundingClientRect(); return { px: parseFloat(getComputedStyle(t).fontSize) * k, room: Math.min(r.left - c.left, c.right - r.right) }; }); });
      for (const g of got) { expect(g.px).toBeGreaterThanOrEqual(12); expect(g.room).toBeGreaterThanOrEqual(1); }
    }).toPass({ timeout: 15000 });
  });
  for (const [lang, w] of [['en', 320], ['en', 390], ['ar', 390], ['ur', 320]] as [string, number][]) test(`with the text size raised by a third the Saturday drawing's words still never meet, nor leave their pills (${lang}, ${w})`, async ({ page }) => {
    await rider(page, lang, w);
    await page.addStyleTag({ content: 'html{font-size:20.8px}' });
    await page.evaluate(`selectEvent('community');showSessInfo('2026-12-19-sat')`);
    await expect(page.locator('svg.sr-route')).toBeVisible();
    await expect(async () => {
      const got = await page.locator('svg.sr-route').evaluate((s) => [...s.querySelectorAll('text')].map((t) => { const r = t.getBoundingClientRect(), p = t.parentElement!.matches('.sr-pill') ? t.previousElementSibling!.getBoundingClientRect() : r; return { in: r.left >= p.left && r.right <= p.right, l: r.left, r: r.right, t: r.top + 3, b: r.bottom - 3 }; }));
      expect(got).toHaveLength(5);
      expect(got.every((g) => g.in)).toBe(true);
      expect(got.some((a, i) => got.some((b, k) => k > i && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b))).toBe(false);
    }).toPass({ timeout: 15000 });
  });
  test('a Community row: the date, and the hours on a line of their own, with no loose dot between them', async ({ page }) => {
    await rider(page);
    await page.evaluate(`setCustTab('members')`);
    const row = page.locator('#hub-body .hub-soon small').first();
    await expect(row.locator('bdi')).toHaveCount(2);
    await expect(row).not.toContainText(/2026\s*·/);
    const y = await row.locator('bdi').evaluateAll((b) => b.map((x) => x.getBoundingClientRect().top));
    expect(y[1]).toBeGreaterThan(y[0] + 8);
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
