import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// The owner's picks of 2026-12-30: Community and Results in one centred column on a computer with Back at its start (71), one
// look for a list with nothing in it (72), a select's arrow drawn as the set's chevron and the search box with a field's
// corner (76). Everything is stubbed; the clock is fixed.

const NOW = Date.parse('2026-12-11T14:30:00Z'); // Friday, 17:30 in Riyadh
type Row = Record<string, unknown>;
const night = (d: string, day: string, o: Row = {}): Row => ({ id: d, session_date: d, day, status: 'open', capacity: 40, created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":12}', ...o });
const NIGHTS = [night('2026-12-13', 'Sunday'), night('2026-12-17', 'Thursday')];
const booked = (o: Row = {}): Row => ({ id: 'q1', name: 'Lina Haddad', customer_id: 'c1', session_id: '2026-12-17', session_day: 'Thursday', session_date: '2026-12-17', queue_num: 7, status: 'waiting', paid: false, price: 75, type_preference: 'Road', registered_at: '2026-12-10T10:00:00Z', created_at: 5, ...o });
const post = (id: number): Row => ({ id, event: 'Race Arabia 2026', event_ar: 'ريس أرابيا 2026', title: 'Our riders on the podium', title_ar: 'دراجونا على منصة التتويج', date: '2026-11-28', link: '', photo: false, sessions: [], rows: 2, members_only: false, published_at: '2026-11-30T10:00:00Z' });

async function open(page: Page, o: { lang?: string; width?: number; fx?: Fixtures } = {}) {
  await page.clock.setFixedTime(NOW);
  await page.setViewportSize({ width: o.width || 390, height: 900 });
  await page.addInitScript((l) => localStorage.setItem('cq_lang', l), o.lang || 'en');
  await stubSupabase(page, { sessions: NIGHTS, queue_entries: [], bikes: [], customers: [], 'rpc:community_member': true,
    'rpc:customer_race_news': { ok: true, race: null, dot: false, sessions: {}, latest: null }, 'rpc:results_list': { ok: true, items: [post(7)], signed_in: true }, ...o.fx });
  await loginCustomer(page, { id: 'c1', name: 'Lina Haddad' });
  await page.goto('/');
  await waitForSb(page);
}
const box = async (page: Page, sel: string) => { const b = await page.locator(sel).boundingBox(); expect(b, sel).not.toBeNull(); return b!; };

/** The block as it is drawn: the circle, the drawing in it, the line, and how many buttons. */
const look = (page: Page, sel: string) => page.locator(sel).evaluate((el) => {
  const c = el.querySelector('.es-ic')!, s = c.querySelector('svg')!, m = el.querySelector('.es-msg')!, r = (e: Element) => e.getBoundingClientRect();
  const mid = (e: Element) => r(e).left + r(e).width / 2;
  return { circle: [r(c).width, r(c).height], round: getComputedStyle(c).borderRadius, icon: r(s).width, drawn: s.innerHTML.length > 0, size: getComputedStyle(m).fontSize,
    centred: Math.abs(mid(c) - mid(el)) < 1 && Math.abs(mid(m) - mid(el)) < 1, under: r(m).top >= r(c).bottom, buttons: el.querySelectorAll('button').length };
});
const BLOCK = { circle: [72, 72], round: '50%', icon: 40, drawn: true, size: '15px', centred: true, under: true };

test.describe('@customer:look wide pages in one centred column', () => {
  for (const lang of ['en', 'ar']) {
    test(`Community and Results are 720 px in the middle, Back at the column's start (${lang})`, async ({ page }) => {
      await open(page, { lang, width: 1440 });
      const rtl = lang === 'ar';
      await page.evaluate(`setCustTab('members')`);
      const c = await box(page, '#tab-members');
      expect(c.width).toBe(720);
      expect(Math.abs(c.x + 360 - 720)).toBeLessThanOrEqual(8); // half a scroll bar at most
      const b = await box(page, '#cust-back-btn');
      if (rtl) expect(Math.abs(b.x + b.width - (c.x + c.width))).toBeLessThanOrEqual(1);
      else expect(Math.abs(b.x - c.x)).toBeLessThanOrEqual(1);
      await page.evaluate(`setCustTab('rsec','races')`);
      await expect(page.locator('#rsec-host .rsl-item')).toHaveCount(1);
      const r = await box(page, '#rsec-host');
      expect([r.x, r.width]).toEqual([c.x, 720]);
      await page.evaluate(`setCustTab('account')`); // the wide pages stay wide
      expect((await box(page, '#tab-account')).width).toBeGreaterThan(1000);
    });
  }

  test('the date step keeps its start edge, the List / Calendar switch ends its column; a phone is as before', async ({ page }) => {
    await open(page, { width: 1440 });
    await page.evaluate(`S.selEvent='jcc';S.selSession=null;S.regStep=1;setCustTab('register');renderRegister()`);
    const list = await box(page, '#tab-register .session-picker-wrap'), sw = await box(page, '#tab-register .rc-views'), tab = await box(page, '#tab-register');
    expect([list.x, list.width]).toEqual([tab.x, 720]);
    expect(Math.abs(sw.x + sw.width - (list.x + list.width))).toBeLessThanOrEqual(1);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(`setCustTab('members')`);
    const c = await box(page, '#tab-members'), b = await box(page, '#cust-back-btn');
    expect(c.width).toBeGreaterThan(350);
    expect(Math.abs(b.x - c.x)).toBeLessThanOrEqual(1);
  });
});

test.describe('@customer:look one empty list', () => {
  test('Bookings with nothing: the block, the next open ride and Reserve; Results: the block with no button', async ({ page }) => {
    await open(page, { fx: { 'rpc:results_list': { ok: true, items: [], signed_in: true } } });
    await page.evaluate(`setCustTab('myrides')`);
    expect(await look(page, '#tab-myrides .empty-state')).toEqual({ ...BLOCK, buttons: 2 });
    await expect(page.locator('#tab-myrides .es-msg')).toHaveText('Nothing booked yet.');
    await expect(page.locator('#tab-myrides .rides-zero-next')).toContainText('13 Dec 2026');
    await page.evaluate(`setCustTab('rsec','races')`);
    await expect(page.locator('#rsec-host .es-msg')).toHaveText('No results posted yet');
    expect(await look(page, '#rsec-host .empty-state')).toEqual({ ...BLOCK, buttons: 0 });
  });

  // Arabic's small text is one step larger (2026-12-30)
  test('Past rides with none, and a search no race matches, in Arabic', async ({ page }) => {
    await open(page, { lang: 'ar', fx: { queue_entries: [booked()], 'rpc:my_bookings': [booked()] } });
    await page.evaluate(`setCustTab('myrides')`);
    await expect(page.locator('#tab-myrides .es-msg')).toHaveText('لا توجد جولات مكتملة بعد.');
    expect(await look(page, '#tab-myrides .empty-state')).toEqual({ ...BLOCK, size: '16px', buttons: 0 });
    await page.evaluate(`setCustTab('rsec','races')`);
    await page.locator('#rsr-q').fill('zzzz');
    await expect(page.locator('#rsr-list .es-msg')).toHaveText('لا يوجد سباق يطابق بحثك.');
    expect(await look(page, '#rsr-list .empty-state')).toEqual({ ...BLOCK, size: '16px', buttons: 0 });
  });

  test('nothing ahead after an earlier booking: Reserve under the line; an account with a session without bikes sees no bike', async ({ page }) => {
    const gone = night('2026-12-06', 'Sunday', { status: 'closed' }), old = booked({ session_id: '2026-12-06', session_day: 'Sunday', session_date: '2026-12-06', status: 'done', paid: true, rating_exp: 9, rating_bike: 9 });
    await open(page, { fx: { sessions: [...NIGHTS, gone], queue_entries: [old], 'rpc:my_bookings': [old] } });
    await page.evaluate(`setCustTab('myrides')`);
    const none = page.locator('#tab-myrides .empty-state');
    await expect(none).toHaveCount(1);
    expect(await look(page, '#tab-myrides .empty-state')).toEqual({ ...BLOCK, buttons: 1 });
    const drawn = (k: string) => page.evaluate(`(()=>{const d=document.createElement('div');d.innerHTML=_cuIc('${k}',40,${k === 'bike'});return d.querySelector('svg').innerHTML;})()`);
    expect(await none.locator('svg').evaluate((e) => e.innerHTML)).toBe(await drawn('bike'));
    await none.getByRole('button', { name: 'Reserve' }).click();
    await expect(page.locator('#land-events')).toBeVisible();

    const yoga = night('2026-12-20-yg', 'Sunday', { session_date: '2026-12-20', event_kind: 'community', ride_kind: 'yoga', bike_slots: '{"_time":"17:00 - 18:00"}' });
    const mat = booked({ session_id: '2026-12-20-yg', session_day: 'Sunday', session_date: '2026-12-20', price: 0, type_preference: null });
    await open(page, { fx: { sessions: [...NIGHTS, yoga], queue_entries: [mat], 'rpc:my_bookings': [mat] } });
    await page.evaluate(`setCustTab('myrides')`);
    await expect(none).toHaveCount(1); // the past section
    expect(await none.locator('svg').evaluate((e) => e.innerHTML)).toBe(await drawn('cal'));
  });

  test('no session to book: Home draws no Experiences heading, the date step says it in the block', async ({ page }) => {
    await open(page, { fx: { sessions: [], 'rpc:list_sessions': [] } });
    await page.evaluate('custHome()');
    await expect(page.locator('#land-events')).toBeVisible();
    await expect(page.locator('#hx-xp-h')).toHaveCount(0);
    await page.evaluate(`S.selEvent='jcc';S.selSession=null;S.regStep=1;setCustTab('register');renderRegister()`);
    expect(await look(page, '#tab-register .cu-empty')).toEqual({ ...BLOCK, buttons: 0 });
  });
});

test.describe('@customer:look fields', () => {
  test('a select wears the line chevron at its end, in Arabic at the left; the search box has a field\'s corner', async ({ page }) => {
    await open(page);
    const arrow = () => page.locator('#acc-country').evaluate((el) => { const cs = getComputedStyle(el); return { chevron: cs.backgroundImage.includes('M6 9l6 6 6-6') && cs.backgroundImage.includes("fill='none'"), at: cs.backgroundPositionX, room: parseFloat(cs.direction === 'rtl' ? cs.paddingLeft : cs.paddingRight) >= 26 }; });
    await page.evaluate(`setCustTab('account','residence')`);
    await expect.poll(arrow).toEqual({ chevron: true, at: 'calc(100% - 10px)', room: true }); // the page can be drawn again under a reading
    await page.evaluate(`document.body.classList.add('snd96')`); // the National Day page's select is white too: the same dark arrow
    await page.addStyleTag({ path: 'rider-parts/snd.css' });
    expect(await page.locator('#acc-country').evaluate((el) => { const cs = getComputedStyle(el); return [cs.backgroundColor, cs.backgroundImage.includes('%234A4843')]; })).toEqual(['rgb(255, 255, 255)', true]);
    await page.evaluate(`document.body.classList.remove('snd96')`);
    await page.evaluate(`setCustTab('rsec','races')`);
    await expect(page.locator('.rsr-find')).toHaveCSS('border-top-left-radius', '14px');
    await page.locator('#rsr-q').focus(); // one frame: the box's own, none inside it
    expect(await page.locator('.rsr-find').evaluate((el) => [getComputedStyle(el).outlineStyle, getComputedStyle(el.querySelector('input')!).outlineStyle, getComputedStyle(el.querySelector('input')!).boxShadow])).toEqual(['solid', 'none', 'none']);
    await page.evaluate(`setLang('ar')`);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.evaluate(`setCustTab('account','residence')`);
    await expect.poll(arrow).toEqual({ chevron: true, at: '10px', room: true });
  });
});
