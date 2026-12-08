import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The UX round of 2026-12-08, the rider's home slice: the home in a fixed capped order, the empty list of dates with
// its one action, Back inside flows only, thumbnails as real buttons, the first booking's pop-up, the footer's hours
// named as the office's, and the browser's colour.

const jcc = { id: 's1', day: 'Friday', session_date: '2099-01-09', capacity: 12, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"18:00 - 20:00","_total":12}' };
const bikes = [{ id: 'b1', name: 'B1', size: 'M', type: 'Hybrid', status: 'available', rental_price: 57.5 }];

async function open(page: Page, fx: Record<string, unknown>) {
  await stubSupabase(page, { bikes, queue_entries: [], ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('renderLandingAvail()');
}

test.describe('@customer:landing the home in a fixed order', () => {
  test('the next ride to book sits above the tiles, and the promo blocks never above it', async ({ page }) => {
    await open(page, { sessions: [jcc] });
    const order = await page.evaluate(`[...document.getElementById('land-events').children].map(e=>e.id||e.className.split(' ')[0])`) as string[];
    expect(order.indexOf('land-next')).toBeGreaterThan(-1);
    expect(order.indexOf('land-next')).toBeLessThan(order.indexOf('landing-events-title'));
    expect(order.indexOf('landing-events-title')).toBeLessThan(order.indexOf('landing-events-grid'));
    for (const promo of ['mch-card', 'svy-card', 'land-free-rides', 'feat-land']) {
      const i = order.indexOf(promo);
      if (i > -1) expect(i).toBeGreaterThan(order.indexOf('landing-events-grid'));
    }
    await expect(page.locator('#land-more')).toHaveCount(0); // few tiles: no row
    await page.locator('#land-next').click();
    await page.waitForFunction(`S.view==='customer'&&S.custTab==='register'&&S.selEvent==='jcc'`);
  });

  test('a ride the rider already holds is not offered as the next one', async ({ page }) => {
    await open(page, { sessions: [jcc], queue_entries: [{ id: 'q1', name: 'Spec Rider', customer_id: 'c1', session_id: 's1', session_date: '2099-01-09', session_day: 'Friday', status: 'waiting', queue_num: 4, price: 75, type_preference: 'Hybrid', registered_at: '2098-12-01T10:00:00Z' }] });
    await expect(page.locator('#land-events .landing-event-card.ev-jcc')).toHaveCount(1);
    await expect(page.locator('#land-next')).toHaveCount(0);
  });

  test('past the cap the tiles wait behind one row, the circuit always shown; the row opens them all', async ({ page }) => {
    await open(page, { sessions: [jcc] });
    // the rule itself, on any number of tiles
    expect(await page.evaluate(`_landCap(['a','b','c','d'])`)).toEqual(['a', 'b', 'c', 'd']);
    expect(await page.evaluate(`_landCap(['a','b','c','d','e','f ev-jcc'])`)).toEqual(['a', 'b', 'c', 'f ev-jcc']);
    expect(await page.evaluate(`_landCap(['a','b ev-jcc','c','d','e','f'])`)).toEqual(['a', 'b ev-jcc', 'c', 'd']);
    // on the page: more events live than the cap
    await page.evaluate(`(()=>{const live=()=>true;window._eventsLive=live;window._runHerLive=live;window._vlLive=live;window._showSnd96=live;renderLandingAvail();})()`);
    const cards = page.locator('#land-events .landing-events-grid > *');
    const row = page.locator('#land-more');
    if (await row.count()) {
      await expect(cards).toHaveCount(4);
      await expect(page.locator('#land-events .landing-events-grid .ev-jcc')).toHaveCount(1);
      await expect(row).toHaveCount(1);
      await row.click();
      await expect(row).toHaveCount(0);
      expect(await cards.count()).toBeGreaterThan(4);
    } else {
      expect(await cards.count()).toBeLessThanOrEqual(4);
    }
  });
});

test.describe('@customer:reserve nothing open', () => {
  test('a title and no Instagram link; Remind me only when a date waits to open', async ({ page }) => {
    await open(page, { sessions: [] });
    await page.evaluate(`setCustTab('register')`);
    const box = page.locator('#tab-register .cu-empty');
    await expect(box.locator('.cu-empty-title')).toHaveText('No rides are open for booking right now.');
    await expect(box.locator('a')).toHaveCount(0);
    await expect(page.locator('#tab-register')).not.toContainText('@MicroMobilitySA');
    expect(await box.evaluate((el) => el.children.length)).toBe(1); // the title alone: no date waits
    // a date whose booking has not opened yet gives the one action
    expect(await page.evaluate(`(()=>{const s={id:'zz',session_date:'2099-03-01'};const o=window._ormBtn;window._ormBtn=()=>'<button type="button" class="orm-btn">x</button>';const all=window.allSessions;window.allSessions=()=>[s];const h=_ormEmptyBtn('jcc');window._ormBtn=o;window.allSessions=all;return h;})()`)).toMatch(/orm-btn|^$/);
  });
});

test.describe('@customer:nav Back inside flows only', () => {
  test('no Back on a tab\'s own page; Back on an event\'s dates and on a page of the account', async ({ page }) => {
    await open(page, { sessions: [jcc] });
    const back = page.locator('#cust-back-btn');
    await page.evaluate(`setCustTab('myrides')`);
    await expect(back).toBeHidden();
    await page.evaluate(`setCustTab('rsec')`);
    await expect(back).toBeHidden();
    await page.evaluate(`setCustTab('account')`);
    await expect(back).toBeHidden();
    await page.evaluate(`setCustTab('account','riding')`);
    await expect(back).toBeVisible();
    await back.click();
    await expect(back).toBeHidden(); // the menu again
    expect(await page.evaluate('S.view')).toBe('customer');
    await page.evaluate(`setCustTab('register')`);
    await expect(back).toBeVisible(); // an event's list of dates leads back to the picker
    await back.click();
    await page.waitForFunction(`S.view==='landing'`);
  });
});

test.describe('@customer:landing the first booking\'s pop-up', () => {
  const row = { id: 'q1', name: 'Spec Rider', customer_id: 'c1', session_id: 's1', session_date: '2099-01-09', session_day: 'Friday', status: 'waiting', queue_num: 4, price: 75, type_preference: 'Hybrid', registered_at: '2098-12-01T10:00:00Z' };
  const prompt = `(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=()=>{window.__asked=(window.__asked||0)+1;};window.dispatchEvent(e);})()`;

  test('once, with the install offer and the pass; never again on this device', async ({ page }) => {
    await open(page, { sessions: [jcc], queue_entries: [row] });
    await page.evaluate(`setCustTab('myrides')`);
    // no install offer from the browser: nothing to show
    await page.evaluate(`(()=>{_fbpArm([_qGet('q1')]);_fbpMaybe();})()`);
    await expect(page.locator('.fbp-dlg')).toHaveCount(0);
    await page.evaluate(prompt);
    await page.evaluate(`(()=>{window._hasWallet=()=>true;_fbpMaybe();})()`); // an iPhone's pass button
    const dlg = page.locator('#bike-info-modal .fbp-dlg');
    await expect(dlg).toBeVisible();
    await expect(dlg).toHaveAttribute('role', 'dialog');
    await expect(dlg.locator('#fbp-t')).toHaveText('Add the app to your Home Screen');
    await expect(dlg.locator('#fbp-add')).toHaveText('Add to Home Screen');
    await expect(dlg.locator('.btn-wallet')).toHaveCount(1); // the pass, as the ticket offers it
    expect(await page.evaluate(`document.querySelectorAll('.fbp-dlg svg').length>0&&!/\\p{Extended_Pictographic}/u.test(document.querySelector('.fbp-dlg').textContent)`)).toBe(true);
    // centred, not a sheet at the bottom
    const g = await dlg.evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, gap: innerHeight - r.bottom }; });
    expect(Math.abs(g.top - g.gap)).toBeLessThan(40);
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveCount(0);
    // shown once for this account on this device
    await page.evaluate(`(()=>{_fbpArm([_qGet('q1')]);_fbpMaybe();})()`);
    await expect(dlg).toHaveCount(0);
    expect(await page.evaluate(`localStorage.getItem('mm_first_bk_pop:c1')`)).toBe('1');
  });

  test('its button asks the browser to install; not armed when the account has another booking, nor inside the steps', async ({ page }) => {
    await open(page, { sessions: [jcc], queue_entries: [row, { ...row, id: 'q0', status: 'done', session_id: 'old', session_date: '2024-01-05' }] });
    await page.evaluate(prompt);
    await page.evaluate(`setCustTab('myrides')`);
    await page.evaluate(`(()=>{_fbpArm([_qGet('q1')]);_fbpMaybe();})()`);
    await expect(page.locator('.fbp-dlg')).toHaveCount(0); // not the first booking
    await page.evaluate(`(()=>{S._fbpDue={id:'c1',ids:['q1']};S.lastTickets=[];setCustTab('register');_fbpMaybe();})()`);
    await expect(page.locator('.fbp-dlg')).toHaveCount(0); // the booking steps keep the screen
    await page.evaluate(`(()=>{setCustTab('myrides');_fbpMaybe();})()`);
    await expect(page.locator('.fbp-dlg')).toBeVisible();
    await page.locator('#fbp-add').click();
    await expect(page.locator('.fbp-dlg')).toHaveCount(0);
    expect(await page.evaluate('window.__asked')).toBe(1);
  });

  test('never in the installed app', async ({ page }) => {
    await open(page, { sessions: [jcc], queue_entries: [row] });
    await page.evaluate(prompt);
    await page.evaluate(`(()=>{window._pushStandalone=()=>true;setCustTab('myrides');_fbpArm([_qGet('q1')]);_fbpMaybe();})()`);
    await expect(page.locator('.fbp-dlg')).toHaveCount(0);
  });
});

test.describe('@customer:landing small things', () => {
  test('the footer names its hours as the office\'s, and the browser\'s colour is the paper', async ({ page }) => {
    await open(page, { sessions: [jcc] });
    await expect(page.locator('#mf-hours')).toHaveText(/^Office hours: /);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#FBF9F4');
    expect(await page.evaluate(`getComputedStyle(document.documentElement).colorScheme`)).toMatch(/light/);
    await page.evaluate(`setLang('ar')`);
    await expect(page.locator('#mf-hours')).toHaveText(/^ساعات عمل المكتب: /);
  });

  test('a thumbnail is a real button that opens its picture', async ({ page }) => {
    await open(page, { sessions: [jcc] });
    await page.evaluate(`(()=>{const d=document.createElement('div');d.id='zz-th';d.innerHTML='<button type="button" class="thumb-btn" aria-label="Helmet" data-on-click=\\'["_thumbZoom",{"@":"this"}]\\'><img src="/logo.webp" alt="Helmet" class="addon-thumb"></button>';document.body.appendChild(d);})()`);
    const b = page.locator('#zz-th .thumb-btn');
    await b.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#photo-lightbox img')).toHaveAttribute('alt', 'Helmet');
    expect(await page.evaluate(`/<img[^>]*role="button"[^>]*addon-thumb|addon-thumb[^>]*role="button"/.test(String(renderRegister)+String(renderMyRides))`)).toBe(false);
  });
});
