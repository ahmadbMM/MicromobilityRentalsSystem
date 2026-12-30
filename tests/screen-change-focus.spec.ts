import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// Screen readers, keyboards and doubled text on the rider's screens (2026-12-31):
// - a screen change puts the keyboard's place on the new screen's heading, and each tab has its own title;
// - a pop-up whose opener is gone lands on the heading, not on the start of the page;
// - "Skip to content" is a signed-in rider's first Tab stop too;
// - with the phone's text at 150% and more the bottom bar shows its icons alone and the language pill grows with its word,
//   giving way to the globe when the bar is full.

const NEXT = '2099-02-21';
const ride = (id: string) => ({ id, session_date: id, day: 'Saturday', status: 'open', capacity: 12, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":12}' });
const booking = { id: 'q1', session_id: NEXT, session_day: 'Saturday', session_date: NEXT, queue_num: 7, name: 'Lina Haddad', phone: '0550000001',
  customer_id: 'c1', type_preference: 'Road', size: 'M', height: 168, status: 'waiting', paid: false, price: 75, registered_at: '2099-01-01T10:00:00Z' };

async function open(page: Page, o: { lang?: string; signedIn?: boolean; w?: number; h?: number; member?: boolean } = {}) {
  const lang = o.lang || 'en', sessions = [ride('2099-02-14'), ride(NEXT)];
  await page.setViewportSize({ width: o.w || 390, height: o.h || 844 });
  await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, bikes: [], queue_entries: [booking], 'rpc:community_member': !!o.member, 'rpc:chat_peek': { ok: true, n: 0 } });
  if (o.signedIn !== false) await loginCustomer(page, { id: 'c1', name: 'Lina Haddad', height: 168, type_preference: 'Road' });
  await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  await page.goto('/');
  await waitForSb(page);
  await page.locator(`html[lang^="${lang}"]`).waitFor();
}
const nav = (page: Page, i: number) => page.locator('#cust-bottom-nav .cust-bnav-btn:not([hidden])').nth(i);
/** A tab opened as a keyboard does it: the place on its button, then Enter. */
async function enter(page: Page, i: number) { await nav(page, i).focus(); await page.keyboard.press('Enter'); }
const scale = (page: Page, pct: number) => page.addStyleTag({ content: `html{font-size:${pct}%}` });

test.describe('@customer:a11y a screen change, the skip button and doubled text', () => {
  test('a tab opened by keyboard: the place is on its heading, the page has not moved, the tab has its own title', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('MicroMobility Experiences');
    await enter(page, 1);
    const h = page.locator('#tab-myrides h1.page-title');
    await expect(h).toBeFocused();
    await expect(h).toHaveText(/Bookings/);
    expect(await page.evaluate('scrollY')).toBe(0);
    await expect(page).toHaveTitle('Bookings · MicroMobility Experiences');
    await enter(page, 3);
    await expect(page.locator('#tab-account h1')).toBeFocused();
    await expect(page).toHaveTitle('Account · MicroMobility Experiences');
    await enter(page, 2);
    await expect(page.locator('#tab-rsec h1.page-title')).toBeFocused();
    await expect(page).toHaveTitle('Results · MicroMobility Experiences');
    await enter(page, 0);
    await expect(page.locator('#view-landing h1:visible')).toBeFocused();
    await expect(page).toHaveTitle('MicroMobility Experiences');
  });

  test('the heading is drawn again when the bookings land: the place is given back to the new one', async ({ page }) => {
    await open(page);
    await enter(page, 1);
    await expect(page.locator('#tab-myrides h1.page-title')).toBeFocused();
    await page.evaluate(`renderMyRides()`); // a new <h1>: the old one, and the keyboard's place with it, is gone
    await expect(page.locator('#tab-myrides h1.page-title')).toBeFocused();
  });

  test('Arabic: the heading and the title are the page\'s own words', async ({ page }) => {
    await open(page, { lang: 'ar' });
    await enter(page, 1);
    await expect(page.locator('#tab-myrides h1.page-title')).toBeFocused();
    await expect(page).toHaveTitle('الحجوزات · تجارب مايكروموبيليتي');
  });

  test('nothing moves before the person has touched the page', async ({ page }) => {
    // the test's own page.evaluate counts as a touch, so the browser's answer is said here
    await page.addInitScript(() => Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: false, isActive: false } }));
    await open(page);
    await page.evaluate(`setCustTab('myrides')`); // a link or the app itself opened the tab: no key, no tap yet
    await expect(page.locator('#tab-myrides h1.page-title')).toBeVisible();
    expect(await page.evaluate(`[S._a11yK,S._a11yT===undefined,document.activeElement===document.body]`)).toEqual(['myrides', true, true]); // the change was seen, and no move was started
  });

  test('a pop-up that is up keeps the place through a screen change', async ({ page }) => {
    await open(page);
    await page.evaluate(`setCustTab('myrides')`);
    // a dialog over the new screen holds the keyboard: the heading behind it does not take it
    await page.locator('#tab-myrides button.cu-tk-more').first().click();
    const dlg = page.locator('.modal-backdrop:visible [role="dialog"]');
    await expect(dlg).toBeVisible();
    await page.evaluate(`setCustTab('account')`);
    await page.waitForFunction(`S._a11yK==='account/'&&!!S._a11yT`); // the move was started
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))); // and its first pass has run
    expect(await page.evaluate(`!!document.activeElement.closest('.modal-backdrop')`)).toBe(true);
  });

  test('a page of Account: its heading on the way in, its row on the way back', async ({ page }) => {
    await open(page);
    await enter(page, 3);
    await page.locator('#acc-r-riding').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#acc-pg-riding-h')).toBeFocused();
    await page.goBack();
    await expect(page.locator('#acc-r-riding')).toBeFocused();
    // Stats is a part of the same screen: its button stays, and keeps the place
    const stats = page.locator('#tab-account [data-acc-view="stats"]');
    await stats.focus();
    await page.keyboard.press('Enter');
    await expect(stats).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => new Promise((f) => setTimeout(f, 500)));
    await expect(stats).toBeFocused();
  });

  test('a tap that gave its button no focus (an iPhone): the pop-up closed, the button has the place', async ({ page }) => {
    await open(page);
    await enter(page, 1);
    await expect(page.locator('#tab-myrides h1.page-title')).toBeFocused(); // where the place is when the button is tapped
    const more = page.locator('#tab-myrides button.cu-tk-more').first();
    await more.evaluate((b: HTMLElement) => { b.addEventListener('mousedown', (e) => e.preventDefault()); }); // as Safari does: the click, without the focus
    await more.click();
    await expect(page.locator('.modal-backdrop:visible [role="dialog"]')).toBeVisible();
    await expect.poll(() => page.evaluate('_mfStack.length')).toBe(1);
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused();
  });

  test('a pop-up closed after its opener was drawn again: the place is on the screen\'s heading', async ({ page }) => {
    await open(page);
    await enter(page, 1);
    await expect(page.locator('#tab-myrides h1.page-title')).toBeFocused();
    await page.evaluate(`clearInterval(S._a11yT)`); // the screen change's own watch is over: what follows is the pop-up's
    const more = page.locator('#tab-myrides button.cu-tk-more').first();
    await more.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.modal-backdrop:visible [role="dialog"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused(); // the opener is there: it has the place back, as before
    await page.keyboard.press('Enter');
    await expect(page.locator('.modal-backdrop:visible [role="dialog"]')).toBeVisible();
    await page.evaluate(`renderMyRides()`); // what a cancelled or changed booking does: the ticket, and its More, are new
    await page.keyboard.press('Escape');
    await expect(page.locator('#tab-myrides h1.page-title')).toBeFocused();
  });

  test('an edited booking saved, then Book another: the place is on each new page\'s heading', async ({ page }) => {
    await open(page);
    const was = { status: 'waiting', type: 'Road', price: 75, paid: false, session: NEXT };
    await page.route(/\/rest\/v1\/rpc\/customer_booking_change/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify({ ok: true, applied: true, rows: [{ id: 'q1', name: 'Lina Haddad', was, now: { ...was, type: 'Hybrid', queue_num: 7 } }], wait: [], more: 0, lockers: 0 }) }));
    await page.evaluate(`S.lastTickets=[];S.selEvent='jcc';S.selSession='${NEXT}';S.regStep=2;setCustTab('register')`);
    await expect.poll(() => page.evaluate('S.modifyEntryId')).toBe('q1');
    await page.evaluate(`S.regBikeTypes=['Hybrid'];S.waiverOk=true;S._waiverSess='${NEXT}';regGoStep(3)`);
    await page.evaluate(`clearInterval(S._a11yT)`); // the step's own watch is over: what follows is the saving's
    const save = page.locator('#tab-register .mm-reg-foot .btn-primary');
    await save.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#bk-ok-t')).toBeFocused();
    const again = page.locator('#tab-register .bk-more');
    await again.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#bk-ok-t')).toHaveCount(0);
    await expect(page.locator('#tab-register .page-title').first()).toBeFocused();
  });

  test('signed in with the keyboard\'s Enter (a phone\'s Go): the greeting has the place, with no ring on a phone', async ({ page, isMobile }) => {
    await stubSupabase(page, { sessions: [], 'rpc:list_sessions': [], bikes: [], queue_entries: [], 'rpc:customer_login': [{ id: 'c1', name: 'Lina Haddad', height: 168, type_preference: 'Road', email: 'x@y.com', phone: '0550000001', session_token: 't' }] });
    await page.goto('/');
    await waitForSb(page);
    await page.fill('#a-identifier', 'x@y.com');
    await page.fill('#a-pwd', 'Zq8xTselah');
    await page.press('#a-pwd', 'Enter');
    const h = page.locator('#view-landing h1:visible');
    await expect(h).toBeFocused();
    await expect(h).toHaveCSS('outline-style', isMobile ? 'none' : 'solid'); // a computer's keyboard keeps its ring
  });

  for (const lang of ['en', 'ar']) {
    test(`Skip to content: a signed-in rider's first stop, to the screen's heading (${lang})`, async ({ page }) => {
      await open(page, { lang });
      const skip = page.locator('#skip-main');
      await expect(skip).toHaveText(lang === 'ar' ? 'الانتقال إلى المحتوى' : 'Skip to content');
      expect((await skip.boundingBox())!.y).toBeLessThan(0); // off the screen until the keyboard is on it
      await page.evaluate(`setCustTab('myrides')`);
      await expect(page.locator('#tab-myrides h1.page-title')).toBeVisible();
      await skip.focus();
      await expect.poll(async () => (await skip.boundingBox())!.y).toBeGreaterThanOrEqual(0);
      expect((await skip.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.keyboard.press('Enter');
      await expect(page.locator('#tab-myrides h1.page-title')).toBeFocused();
    });
  }

  test('Skip to content: not on the sign-in page', async ({ page }) => {
    await open(page, { signedIn: false });
    await expect(page.locator('#skip-main')).toBeHidden();
  });

  test('text at 200%: the bottom bar shows its icons alone and keeps its names; at the usual size the words show', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'an iPhone keeps the text under 135% (html.ios-dt): the bars never reach this state there');
    await open(page, { member: true });
    const lbl = page.locator('#bnav-myrides-lbl');
    expect((await lbl.boundingBox())!.width).toBeGreaterThan(20);
    await scale(page, 135);
    expect((await lbl.boundingBox())!.width).toBeGreaterThan(20); // an iPhone's largest: words still
    await scale(page, 200);
    await expect.poll(async () => (await lbl.boundingBox())!.width).toBeLessThanOrEqual(1);
    expect((await lbl.boundingBox())!.height).toBeLessThanOrEqual(1);
    for (const name of ['Home', 'Bookings', 'Community', 'Results', 'Account']) await expect(page.locator('#cust-bottom-nav').getByRole('button', { name, exact: true })).toBeVisible();
    // every icon inside its own button, none over its neighbour
    const boxes = await page.locator('#cust-bottom-nav .cust-bnav-btn:not([hidden]) svg').evaluateAll((l) => l.map((s) => { const r = s.getBoundingClientRect(), b = s.closest('button')!.getBoundingClientRect(); return [r.left >= b.left && r.right <= b.right, Math.round(r.width)]; }));
    expect(boxes.length).toBe(5);
    for (const [inside, w] of boxes) { expect(inside).toBe(true); expect(w).toBe(26); }
    // evenly set: the hidden words do not size their buttons
    const at = await page.locator('#cust-bottom-nav .cust-bnav-btn:not([hidden]) svg').evaluateAll((l) => l.map((s) => { const r = s.getBoundingClientRect(); return r.left + r.width / 2; }));
    const gaps = at.slice(1).map((x, i) => x - at[i]);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(2);
    // and the tab still opens by its name
    await page.locator('#cust-bottom-nav').getByRole('button', { name: 'Bookings', exact: true }).click();
    await expect(page.locator('#tab-myrides')).toBeVisible();
  });

  test('text at 200%: the language pill holds its word beside the account, and gives way to the globe when the bar is full', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'an iPhone keeps the text under 135% (html.ios-dt): the bars never reach this state there');
    await open(page);
    const pill = page.locator('#lang-sw'), acc = page.locator('#topbar .cust-topbar-link'), globe = page.locator('#topbar .lang-wrap');
    expect(Math.round((await pill.boundingBox())!.width)).toBe(78); // the usual size: the box it always had
    expect(Math.round((await pill.boundingBox())!.height)).toBe(36);
    await scale(page, 200);
    await expect.poll(async () => (await pill.boundingBox())!.width).toBeGreaterThan(100);
    const fits = async () => page.evaluate(() => { const p = document.getElementById('lang-sw')!, s = p.querySelector('span:not([lang="' + document.documentElement.lang + '"])')!.getBoundingClientRect(), b = p.getBoundingClientRect(); return s.left >= b.left && s.right <= b.right; });
    expect(await fits()).toBe(true); // the word inside its pill
    const gap = async () => { const p = (await pill.boundingBox())!, a = (await acc.boundingBox())!; return Math.min(Math.abs(a.x - (p.x + p.width)), Math.abs(p.x - (a.x + a.width))); };
    expect(await gap()).toBeGreaterThanOrEqual(4); // and clear of the account mark
    await expect(globe).toBeHidden();
    // a narrow phone on a ride day (the ticket icon is in the bar): no room for the grown word
    await page.setViewportSize({ width: 320, height: 640 });
    await page.evaluate(`document.querySelector('#topbar .chrome-today').hidden=false`);
    await expect(pill).toBeHidden();
    await expect(globe).toBeVisible();
    await expect(globe.locator('select option')).toHaveCount(16); // every language is still one tap away
    expect(await page.evaluate(`document.documentElement.scrollWidth<=window.innerWidth`)).toBe(true);
  });

  for (const lang of ['en', 'ar']) {
    test(`a wide bar with large text keeps the account on the screen: the globe stands in for the pill when the tabs fill it (${lang})`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'the tabs sit in the top bar from 768 px: a computer or a tablet');
      await open(page, { lang, member: true, w: 1280, h: 800 });
      const pill = page.locator('#lang-sw'), globe = page.locator('#topbar .lang-wrap');
      for (const w of [768, 1024, 1100, 1280]) {
        await page.setViewportSize({ width: w, height: 800 });
        await scale(page, 100);
        await expect(pill).toBeVisible(); // the usual size: as it always was
        await expect(globe).toBeHidden();
        for (const pct of [125, 150, 200]) {
          if (w === 768 && pct === 200) continue; // the five tabs alone fill it
          await scale(page, pct);
          const r = await page.evaluate(() => {
            const seen = [...document.querySelectorAll('#topbar .topbar-logo,#customer-tab-nav .tab-btn,#lang-sw,#topbar .lang-wrap,#topbar .chrome-rides,#topbar .cust-topbar-link')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left);
            return { left: seen[0].left, right: Math.max(...seen.map((x) => x.right)), meet: seen.slice(1).some((x, i) => x.left < seen[i].right - 1) };
          });
          expect(r.left, `${w} px at ${pct}%`).toBeGreaterThanOrEqual(0);
          expect(r.right, `${w} px at ${pct}%`).toBeLessThanOrEqual(w);
          expect(r.meet, `${w} px at ${pct}%`).toBe(false);
        }
        // Account > Text size, which the bars follow without the browser's own size changing
        await scale(page, 100);
        for (const pct of ['115', '130']) {
          await page.evaluate((v) => { document.documentElement.dataset.rfs = v; }, pct);
          const r = await page.evaluate(() => {
            const seen = [...document.querySelectorAll('#topbar .topbar-logo,#customer-tab-nav .tab-btn,#lang-sw,#topbar .lang-wrap,#topbar .chrome-rides,#topbar .cust-topbar-link')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left);
            return { left: seen[0].left, right: Math.max(...seen.map((x) => x.right)), meet: seen.slice(1).some((x, i) => x.left < seen[i].right - 1) };
          });
          expect(r.left, `${w} px, Text size ${pct}`).toBeGreaterThanOrEqual(0);
          expect(r.right, `${w} px, Text size ${pct}`).toBeLessThanOrEqual(w);
          expect(r.meet, `${w} px, Text size ${pct}`).toBe(false);
        }
        await page.evaluate(() => { delete document.documentElement.dataset.rfs; });
      }
    });
  }
});
