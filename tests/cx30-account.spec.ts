import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, unlockStaff } from './helpers/supabase';

// Account, three additions (30 Dec 2026):
// - "Riders I book for" under Your details, while Saved riders is on (Settings > Business, public setting saved_riders):
//   each saved rider with bike and height, and Remove, asked first in the centred pop-up (customer_riders_list,
//   customer_rider_remove). Nothing of the list is kept on the phone.
// - "Text size" under Settings: Standard, Large, Larger (100, 115, 130%), kept on the phone (cq_rider_fs), read by the head
//   script into html[data-rfs] before the first paint; it multiplies the one unit every rider size hangs from (--fs-u).
// - a "Privacy Notice" row beside Download my data: the notice's pop-up, nothing asked.

const SAVED = [{ id: 'u1', name: 'Pal Two', height_cm: 171, bike_type: 'Hybrid' }, { id: 'u2', name: 'Kid Three', height_cm: null, bike_type: null }];
const FX = {
  sessions: [], 'rpc:list_sessions': [], queue_entries: [], 'rpc:my_bookings': [],
  'rpc:customer_profile': [{ id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', nationality: 'SA', birth_date: '1990-01-01', gender: 'female', height: 170, type_preference: 'Road' }],
};
type Opt = { lang?: string; fs?: string; path?: string; fx?: Record<string, unknown>; riders?: boolean };
async function rider(page: Page, o: Opt = {}) {
  await stubSupabase(page, { ...FX, ...(o.fx || {}) });
  await loginCustomer(page, { birth_date: '1990-01-01', nationality: 'SA', gender: 'female', height: 170, type_preference: 'Road' });
  await page.addInitScript((x) => {
    localStorage.setItem('cq_lang', x.lang || 'en'); localStorage.setItem('cq_lang_pick', '1');
    if (x.fs && !sessionStorage.getItem('spec_fs')) { sessionStorage.setItem('spec_fs', '1'); localStorage.setItem('cq_rider_fs', x.fs); }
  }, { lang: o.lang, fs: o.fs });
  await page.goto(o.path || '/account');
  await waitForSb(page);
  await expect(page.locator('#acc-r-personal')).toBeAttached();
  if (o.riders) await page.evaluate(`_BIZ={..._BIZ,saved_riders:true};renderAccount()`);
}
const removes = async (page: Page, answer: () => 'ok' | 'down' = () => 'ok') => {
  const sent: unknown[] = [];
  await page.route('**/rpc/customer_rider_remove*', (r) => { sent.push(r.request().postDataJSON()); return answer() === 'down' ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', body: 'true' }); });
  return sent;
};
const unit = (page: Page) => page.evaluate(`getComputedStyle(document.body).getPropertyValue('--fs-u').trim()`);
// the size on show: a choice of the Text size page while it is open (WebKit leaves the menu hidden behind it as it was), else the menu's row
const rowPx = (page: Page) => page.locator('#acc-r-personal .acc-row-t').evaluate((e) => {
  const o = document.querySelector('#ats-host .ats-txt');
  return parseFloat(getComputedStyle(o && o.getClientRects().length ? o : e).fontSize);
});

test.describe('@customer:account Riders I book for', () => {
  test('no row while Saved riders is off; on, the row sits under Riding and its page lists each rider with Remove', async ({ page }) => {
    await rider(page, { fx: { 'rpc:customer_riders_list': SAVED } });
    await expect(page.locator('#acc-r-riding')).toBeVisible();
    await expect(page.locator('#acc-r-riders')).toBeHidden();
    await page.evaluate(`_BIZ={..._BIZ,saved_riders:true};renderAccount()`);
    const row = page.locator('#acc-r-riders');
    await expect(row).toBeVisible();
    await expect(row.locator('.acc-row-t')).toHaveText('Riders I book for');
    await expect(page.locator('#acc-r-riding + #acc-r-riders')).toHaveCount(1);
    await expect(row.locator('xpath=ancestor::div[contains(@class,"acc-grp")]').locator('.acc-grp-h')).toHaveText('Your details');
    await row.click();
    await expect(page).toHaveURL(/\/account\/riders$/);
    await expect(page.locator('#acc-pg-riders-h')).toHaveText('Riders I book for');
    const li = page.locator('#abf-host li');
    await expect(li).toHaveCount(2);
    await expect(li.nth(0).locator('.abf-n')).toHaveText('Pal Two');
    await expect(li.nth(0).locator('.abf-d')).toHaveText('Hybrid · 171 cm');
    await expect(li.nth(1).locator('.abf-n')).toHaveText('Kid Three');
    await expect(li.nth(1).locator('.abf-d')).toHaveCount(0); // a seat: no bike, no height, no empty line
    // nothing of the list on the phone
    expect(await page.evaluate(`Object.keys(localStorage).concat(Object.keys(sessionStorage)).filter(k=>/Pal Two/.test((localStorage.getItem(k)||'')+(sessionStorage.getItem(k)||'')))`)).toEqual([]);
    // every Remove is a 44px target
    for (const b of await page.locator('#abf-host .abf-x').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test('Remove asks first in the centred pop-up; Cancel keeps the rider, Remove takes them off; the last one leaves the empty line', async ({ page }) => {
    await rider(page, { fx: { 'rpc:customer_riders_list': SAVED }, riders: true, path: '/account/riders' });
    const sent = await removes(page);
    const li = page.locator('#abf-host li');
    await expect(li).toHaveCount(2);
    await page.getByRole('button', { name: 'Remove · Pal Two' }).click();
    const dlg = page.locator('#confirm-modal [role=dialog]');
    await expect(dlg).toContainText('Remove Pal Two?');
    const box = (await dlg.boundingBox())!, vw = page.viewportSize()!;
    expect(Math.abs(box.x + box.width / 2 - vw.width / 2)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - vw.height / 2)).toBeLessThan(vw.height * 0.12);
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    await expect(dlg).toHaveCount(0);
    await expect(li).toHaveCount(2);
    expect(sent).toEqual([]);
    await page.getByRole('button', { name: 'Remove · Pal Two' }).click();
    await dlg.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(li).toHaveCount(1);
    await expect(li.locator('.abf-n')).toHaveText('Kid Three');
    expect(sent).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_rider_id: 'u1' }]);
    await expect(page.getByRole('button', { name: 'Remove · Kid Three' })).toBeFocused();
    await page.getByRole('button', { name: 'Remove · Kid Three' }).click();
    await dlg.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.locator('#abf-host .abf-none')).toHaveText('The people you book for show here after a booking.');
    await expect(li).toHaveCount(0);
    expect(sent).toHaveLength(2);
  });

  test('a rider removed in Account is not offered from a past booking in the next one; once booked again they are', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-25T12:00:00Z'));
    const night = (id: string, x = {}) => ({ id, session_date: id, day: 'Tuesday', status: 'open', capacity: 100, created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":100}', ...x });
    const past = (id: string, name: string, h: number) => ({ id, session_id: '2026-12-15', session_day: 'Tuesday', session_date: '2026-12-15', queue_num: 1, name, phone: '0500000001', customer_id: 'c1', type_preference: 'Road', height: h, status: 'done', paid: true, price: 75, registered_at: '2026-12-15T10:00:00Z' });
    const all = [night('2026-12-29'), night('2026-12-15', { status: 'closed' })], rows = [past('q1', 'Spec Rider', 170), past('q2', 'Pal Two', 171), past('q3', 'Kid Three', 124)];
    await rider(page, { fx: { sessions: all, 'rpc:list_sessions': all, queue_entries: rows, 'rpc:my_bookings': rows, 'rpc:customer_rider_save': { ok: true } } });
    let list = SAVED.slice(0, 1);
    await page.route('**/rpc/customer_riders_list*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(list) }));
    await page.route('**/rpc/customer_rider_remove*', (r) => { list = []; return r.fulfill({ status: 200, contentType: 'application/json', body: 'true' }); });
    await page.evaluate(`_BIZ={..._BIZ,saved_riders:true};renderAccount();_accOpen('riders')`);
    await page.getByRole('button', { name: 'Remove · Pal Two' }).click();
    await page.locator('#confirm-modal [role=dialog]').getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.locator('#abf-host li')).toHaveCount(0);
    expect(await page.evaluate(`S._svr||null`)).toBeNull(); // no booking was being made
    const names = page.locator('#rd-ps-1 .rd-p');
    const next = async () => { await page.evaluate(`_regDrop();S.selEvent='jcc';S.selSession='2026-12-29';S.regStep=2;S.regQty=1;S.regRiderNames=[];setCustTab('register');renderRegister()`); await page.evaluate(`setBikeType(0,'Road');changeRegQty(1)`); };
    await next();
    await expect(names.filter({ hasText: 'Kid Three' })).toHaveCount(1); // the other one from that booking still is
    await expect(names.filter({ hasText: 'Pal Two' })).toHaveCount(0);
    await next(); // another booking of the same visit
    await expect(names.filter({ hasText: 'Kid Three' })).toHaveCount(1);
    await expect(names.filter({ hasText: 'Pal Two' })).toHaveCount(0);
    // typed and booked again: offered again
    await page.evaluate(`_svrKeep([{name:'pal  two',height:171,typePreference:'Road'}])`);
    await next();
    await expect(names.filter({ hasText: 'Pal Two' })).toHaveCount(1);
    // the next person on the phone starts with nothing removed
    await page.evaluate(`S._rdOut=['c1|pal two'];doLogout()`);
    expect(await page.evaluate(`S._rdOut`)).toBeNull();
  });

  test('a list that does not come says so with Try again; a refused Remove leaves the rider on the list and says why', async ({ page }) => {
    let down = true, n = 0;
    await rider(page, { riders: false });
    await page.route('**/rpc/customer_riders_list*', (r) => { n++; return down ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SAVED.slice(0, 1)) }); });
    await page.evaluate(`_BIZ={..._BIZ,saved_riders:true};renderAccount();_accOpen('riders')`);
    const err = page.locator('#abf-host .abf-none[role=alert]');
    await expect(err).toHaveText('No connection. Check your internet and try again.');
    await expect(page.locator('#abf-host li')).toHaveCount(0);
    down = false;
    const was = n;
    await page.locator('#abf-host .abf-again').click();
    await expect(page.locator('#abf-host li')).toHaveCount(1);
    expect(n).toBe(was + 1);
    let off = true;
    const sent = await removes(page, () => (off ? 'down' : 'ok'));
    await page.getByRole('button', { name: 'Remove · Pal Two' }).click();
    await page.locator('#confirm-modal [role=dialog]').getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.locator('#err-note')).toBeVisible();
    await expect(page.locator('#abf-host li')).toHaveCount(1); // never shown as removed
    await expect(page.getByRole('button', { name: 'Remove · Pal Two' })).toBeEnabled();
    expect(sent).toHaveLength(1);
    off = false;
    await page.getByRole('button', { name: 'Remove · Pal Two' }).click();
    await page.locator('#confirm-modal [role=dialog]').getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.locator('#abf-host li')).toHaveCount(0);
  });

  test('a database without the list takes the row off the menu; the switch off sends a typed address back to the menu', async ({ page }) => {
    await rider(page, { fx: { 'rpc:customer_riders_list': { __rpcError: { code: 'PGRST202', message: 'Could not find the function public.customer_riders_list(p_id, p_token) in the schema cache' } } }, riders: true });
    await expect(page.locator('#acc-r-riders')).toBeVisible();
    await page.locator('#acc-r-riders').click();
    await expect(page.locator('#acc-r-riders')).toBeHidden();
    await expect(page).toHaveURL(/\/account$/); // back on the menu, not on a page with a title alone
    await expect(page.locator('#acc-pg-riders')).toBeHidden();
    // the switch off: a typed /account/riders is no page either, and Back does not land on it again
    await page.evaluate(`S._abf=null;_BIZ={..._BIZ,saved_riders:false};_accSubSet('riders');S._accFromMenu=false;history.replaceState(_navState(),'','/account/riders');renderAccount()`);
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.locator('#acc-pg-riders')).toBeHidden();
    await expect(page.locator('#acc-r-personal')).toBeVisible();
  });

  test('a first visit whose settings come after Account is drawn: the row and a typed page appear with them, or give way to the menu', async ({ page, context }) => {
    for (const on of [true, false]) {
      const p = on ? page : await context.newPage();
      let go: () => void = () => {};
      const late = new Promise<void>((r) => { go = r; });
      await stubSupabase(p, { ...FX, 'rpc:customer_riders_list': SAVED });
      await loginCustomer(p, { birth_date: '1990-01-01', nationality: 'SA', gender: 'female', height: 170, type_preference: 'Road' });
      await p.addInitScript(() => { localStorage.removeItem('cq_biz_pub'); localStorage.setItem('cq_lang', 'en'); localStorage.setItem('cq_lang_pick', '1'); });
      await p.route(/\/rest\/v1\/site_content\?.*biz\.public/, async (r) => { await late; await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(on ? [{ key: 'biz.public', value: { saved_riders: true } }] : []) }); });
      await p.goto('/account/riders');
      await waitForSb(p);
      await expect(p.locator('#acc-pg-riders')).toBeVisible();
      await expect(p.locator('#abf-host li')).toHaveCount(0);
      go();
      if (on) { await expect(p.locator('#abf-host li')).toHaveCount(2); await expect(p.locator('#acc-r-riders')).not.toHaveAttribute('hidden'); }
      else { await expect(p).toHaveURL(/\/account$/); await expect(p.locator('#acc-r-personal')).toBeVisible(); await expect(p.locator('#acc-r-riders')).toBeHidden(); }
    }
  });

  test('Arabic: the row, the page and the question, right to left', async ({ page }) => {
    await rider(page, { lang: 'ar', fx: { 'rpc:customer_riders_list': SAVED }, riders: true });
    await page.waitForFunction(`S.lang==='ar'&&t('abfTitle')==='من أحجز لهم'`);
    await page.evaluate(`renderAccount()`);
    await expect(page.locator('#acc-r-riders .acc-row-t')).toHaveText('من أحجز لهم');
    await page.locator('#acc-r-riders').click();
    const li = page.locator('#abf-host li');
    await expect(li).toHaveCount(2);
    await expect(li.nth(0).locator('.abf-x')).toHaveText('حذف');
    const name = (await li.nth(0).locator('.abf-n').boundingBox())!, btn = (await li.nth(0).locator('.abf-x').boundingBox())!;
    expect(btn.x).toBeLessThan(name.x); // Remove at the row's end, which is the left
    await li.nth(0).locator('.abf-x').click();
    await expect(page.locator('#confirm-modal [role=dialog]')).toContainText('حذف Pal Two؟');
  });

  test('sign-out drops the list from memory', async ({ page }) => {
    await rider(page, { fx: { 'rpc:customer_riders_list': SAVED }, riders: true, path: '/account/riders' });
    await expect(page.locator('#abf-host li')).toHaveCount(2);
    await page.evaluate(`doLogout()`);
    expect(await page.evaluate(`S._abf`)).toBeNull();
  });
});

// An iPhone's text follows the phone's own size (html.ios-dt in styles.css), between limits: another unit, the same steps.
const unitOf = (page: Page, f: 100 | 130) => page.evaluate((x) => {
  const ios = document.documentElement.classList.contains('ios-dt');
  return x === 100 ? (ios ? 'clamp(1px, calc(1rem / 17), 1.35px)' : '.0625rem') : ios ? 'clamp(1.3px, calc(1rem / 17 * 1.3), 1.35px)' : 'calc(.0625rem * 1.3)';
}, f);
test.describe('@customer:account Text size', () => {
  test('a row under Settings says the size in use; its page holds three choices, a tap applies at once and is kept on the phone', async ({ page }) => {
    await rider(page);
    const row = page.locator('#acc-r-textsize');
    await expect(row).toBeVisible();
    await expect(row.locator('.acc-row-t')).toHaveText('Text size');
    await expect(page.locator('#acc-v-textsize')).toHaveText('Standard');
    await expect(row.locator('xpath=ancestor::div[contains(@class,"acc-grp")]').locator('.acc-grp-h')).toHaveText('Settings');
    await expect(page.locator('#acc-lang-btn + #acc-r-textsize')).toHaveCount(1);
    expect(await unit(page)).toBe(await unitOf(page, 100));
    const base = await rowPx(page);
    await row.click();
    await expect(page).toHaveURL(/\/account\/textsize$/);
    const g = page.locator('#ats-host[role=radiogroup]');
    await expect(g.locator('input[name="ats-fs"]')).toHaveCount(3);
    await expect(g.locator('.ats-txt')).toHaveText(['Standard', 'Large', 'Larger']);
    await expect(g.locator('input[value="100"]')).toBeChecked();
    for (const o of await g.locator('.ats-opt').all()) expect((await o.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await g.locator('.ats-opt', { hasText: 'Larger' }).click();
    expect(await page.evaluate(`document.documentElement.getAttribute('data-rfs')`)).toBe('130');
    expect(await page.evaluate(`localStorage.getItem('cq_rider_fs')`)).toBe('130');
    await expect.poll(() => rowPx(page)).toBeCloseTo(base * 1.3, 1);
    await expect(page.locator('#acc-v-textsize')).toHaveText('Larger');
    // the arrow keys move inside the group (native radios)
    await g.locator('input[value="130"]').focus();
    await page.keyboard.press('ArrowUp');
    await expect(g.locator('input[value="115"]')).toBeChecked();
    await expect.poll(() => rowPx(page)).toBeCloseTo(base * 1.15, 1);
    await expect(page.locator('#acc-v-textsize')).toHaveText('Large');
    // kept: a reload opens in it, before the app has drawn anything
    await page.reload();
    await waitForSb(page);
    expect(await page.evaluate(`document.documentElement.getAttribute('data-rfs')`)).toBe('115');
    await expect(page.locator('#ats-host input[value="115"]')).toBeChecked();
    await expect.poll(() => rowPx(page)).toBeCloseTo(base * 1.15, 1);
    // Standard keeps nothing
    await page.locator('#ats-host .ats-opt', { hasText: 'Standard' }).click();
    expect(await page.evaluate(`[document.documentElement.getAttribute('data-rfs'),localStorage.getItem('cq_rider_fs')]`)).toEqual([null, null]);
    expect(await unit(page)).toBe(await unitOf(page, 100));
    await expect.poll(() => rowPx(page)).toBeCloseTo(base, 1);
  });

  test('the size is on the page before its first frame, signed out too; anything else kept under the name is ignored', async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('spec_once')) { sessionStorage.setItem('spec_once', '1'); localStorage.setItem('cq_rider_fs', '130'); } // the first load only
      new MutationObserver((_m, o) => { if (document.body) { (window as unknown as { __first: string | null }).__first = document.documentElement.getAttribute('data-rfs'); o.disconnect(); } }).observe(document, { childList: true, subtree: true });
    });
    await stubSupabase(page, FX);
    await page.goto('/');
    await waitForSb(page);
    expect(await page.evaluate('window.__first')).toBe('130');
    expect(await unit(page)).toBe(await unitOf(page, 130));
    await page.evaluate(`localStorage.setItem('cq_rider_fs','400')`);
    await page.reload();
    await waitForSb(page);
    expect(await page.evaluate(`document.documentElement.getAttribute('data-rfs')`)).toBeNull();
    expect(await unit(page)).toBe(await unitOf(page, 100));
  });

  test('a phone that refuses to keep anything still applies the choice for the visit', async ({ page }) => {
    await page.addInitScript(() => {
      const g = Storage.prototype.getItem, s = Storage.prototype.setItem;
      Storage.prototype.getItem = function (k: string) { if (k === 'cq_rider_fs') throw new Error('blocked'); return g.call(this, k); };
      Storage.prototype.setItem = function (k: string, v: string) { if (k === 'cq_rider_fs') throw new Error('blocked'); return s.call(this, k, v); };
    });
    await rider(page, { path: '/account/textsize' });
    await expect(page.locator('#ats-host input[value="100"]')).toBeChecked();
    await page.locator('#ats-host .ats-opt', { hasText: 'Large', hasNotText: 'Larger' }).click();
    expect(await page.evaluate(`document.documentElement.getAttribute('data-rfs')`)).toBe('115');
    await expect(page.locator('#acc-v-textsize')).toHaveText('Large');
  });

  test('an iPhone starts from the phone\'s own size and stops at the 135% it already had', async ({ page }) => {
    await rider(page, { fs: '130' });
    await page.evaluate(`document.documentElement.classList.add('ios-dt')`);
    expect(await unit(page)).toBe('clamp(1.3px, calc(1rem / 17 * 1.3), 1.35px)');
    await page.addStyleTag({ content: 'html.ios-dt{font:20px/1.4 sans-serif !important}' }); // the phone's own text raised
    const px = await page.evaluate(`(()=>{const d=document.createElement('div');d.style.cssText='position:absolute;width:calc(100 * var(--fs-u))';document.body.appendChild(d);const w=d.getBoundingClientRect().width;d.remove();return w;})()`);
    expect(px).toBeCloseTo(135, 0);
  });

  test('staff screens never take the rider\'s size', async ({ page }) => {
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [] });
    await unlockStaff(page);
    await page.addInitScript(() => localStorage.setItem('cq_rider_fs', '130'));
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`document.body.classList.contains('view-staff')`);
    expect(await unit(page)).toBe('');
    expect(await page.evaluate(`getComputedStyle(document.body).zoom`)).toBe('1');
  });

  test('Larger on a 320px phone in Arabic: the Account menu and the size page stay inside the screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await rider(page, { lang: 'ar', fs: '130' });
    await page.waitForFunction(`S.lang==='ar'&&t('atsTitle')==='حجم النص'`);
    await page.evaluate(`renderAccount()`);
    await expect(page.locator('#acc-r-textsize .acc-row-t')).toHaveText('حجم النص');
    await expect(page.locator('#acc-v-textsize')).toHaveText('أكبر');
    const wide = () => page.evaluate(`document.documentElement.scrollWidth-window.innerWidth`);
    expect(await wide()).toBeLessThanOrEqual(0);
    await page.locator('#acc-r-textsize').click();
    await expect(page.locator('#ats-host .ats-txt')).toHaveText(['عادي', 'كبير', 'أكبر']);
    expect(await wide()).toBeLessThanOrEqual(0);
  });

  test('Larger on a phone: an Account row says its value under its name, whole; the tab bar\'s names stop growing', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await rider(page, { fs: '130' });
    await expect(page.locator('#acc-v-contact')).toHaveText(/\d{9}/); // drawn, not only on the page
    const name = (await page.locator('#acc-r-contact .acc-row-t').boundingBox())!, val = (await page.locator('#acc-v-contact').boundingBox())!;
    expect(val.y).toBeGreaterThanOrEqual(name.y + name.height - 1); // under, not beside
    expect(Math.abs(val.x - name.x)).toBeLessThan(2);
    expect(await page.locator('#acc-v-contact').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true); // 0500000001, not 05000…
    // a row with no value keeps its name in the middle
    const row = (await page.locator('#acc-pv-btn').boundingBox())!, t = (await page.locator('#acc-pv-btn .acc-row-t').boundingBox())!;
    expect(Math.abs(row.y + row.height / 2 - (t.y + t.height / 2))).toBeLessThan(2);
    expect(await page.locator('#cust-bottom-nav .cust-bnav-btn span').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeLessThanOrEqual(13);
    // Standard again: side by side, as it was
    await page.evaluate(`_atsSet('100')`);
    const n2 = (await page.locator('#acc-r-contact .acc-row-t').boundingBox())!, v2 = (await page.locator('#acc-v-contact').boundingBox())!;
    expect(v2.x).toBeGreaterThan(n2.x + n2.width - 1);
    // the narrowest phone at Larger: a mobile number is whole in its box, beside its dial code
    await page.evaluate(`_atsSet('130')`);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.locator('#acc-r-contact').click();
    const num = page.locator('#acc-pg-contact .phone-num').first();
    await expect(num).toHaveValue(/^\d{9,10}$/);
    expect(await num.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  });
});

test.describe('@customer:account Text size, the events', () => {
  const ev = { status: 'open', created_at: 1, event_kind: 'community', hide_queue: true, open_to_all: false, needs_approval: false, capacity: 80, spots: 80, paid_ride: false };
  const SAT = { ...ev, id: '2099-12-05-2', session_date: '2099-12-05', day: 'Saturday', ride_kind: 'saturday', needs_approval: true, bike_slots: '{"_time":"05:45 - 06:15"}' };
  const T1 = { ...ev, id: '2099-04-16-t1', session_date: '2099-04-16', day: 'Thursday', ride_kind: 't100r', location: 'Jeddah', bike_slots: '{"_time":"06:00 - 18:00"}' };
  const VL = { ...ev, id: '2099-10-26-vl', session_date: '2099-10-26', day: 'Monday', ride_kind: 'vlap', paid_ride: true, price: 150, location: 'JCC', bike_slots: '{"_time":"16:30 - 17:15"}' };
  const mine = (s: { id: string; day: string; session_date: string }, o = {}) => ({ id: 'q1abc', name: 'Spec Rider', customer_id: 'c1', session_id: s.id, session_day: s.day, session_date: s.session_date, queue_num: 3, status: 'waiting', paid: false, price: 0, type_preference: 'Road', height: 168, size: '', registered_at: '2099-01-01T10:00:00Z', waiver_version: '2026-11-v4', ...o });
  const open = async (page: Page, s: typeof SAT | typeof T1 | typeof VL, rows: unknown[], lang = 'en') => {
    await rider(page, { fs: '130', lang, fx: { sessions: [s], 'rpc:list_sessions': [s], queue_entries: rows, 'rpc:my_bookings': rows, 'rpc:community_member': true, 'rpc:t100_member': true, 'rpc:vlap_member': true } });
    if (lang !== 'en') await page.waitForFunction(`S.lang==='${lang}'&&_langLoaded('${lang}')`);
  };

  for (const [lang, name, w] of [['en', 'Saturday Social Ride', 360], ['ar', 'جولة السبت الاجتماعية', 360], ['pt', 'Passeio social de sábado', 320]] as const) test(`Larger on a ${w}px phone: the Saturday ticket keeps the whole of its name and its buttons' words (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 760 });
    await open(page, SAT, [mine(SAT, { approval: 'pending' })], lang);
    await page.evaluate(`_loadQrcode().then(()=>setCustTab('myrides'))`);
    const h = page.locator('#tab-myrides .ticket-num.tk-title');
    await expect(h).toHaveText(name);
    // every line of the words is inside the box that is drawn
    expect(await h.evaluate((e) => { const g = document.createRange(); g.selectNodeContents(e); const b = e.getBoundingClientRect(); return [...g.getClientRects()].every((r) => (r.top + r.bottom) / 2 < b.bottom && r.right <= b.right + 1 && r.left >= b.left - 1); })).toBe(true);
    const btns = page.locator('#tab-myrides .cu-tk-btns :is(a,button):visible');
    expect(await btns.count()).toBeGreaterThan(0);
    expect(await btns.evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))).toEqual([]);
  });

  test('Larger: T100\'s code stays on one line on the ticket and in its pop-up, down to 320px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, T1, [mine(T1, { t1_race: 't100', type_preference: 'None' })]);
    await page.evaluate(`_t1PubSet({on:true,at:'2099-04-16T00:00:00+03:00'});_loadQrcode().then(()=>setCustTab('myrides'))`);
    const code = page.locator('.t1-code-v:visible');
    await expect(code.first()).toHaveText('MICROMOBILITY15');
    for (const w of [390, 360, 320]) {
      await page.setViewportSize({ width: w, height: 760 });
      const n = await code.evaluateAll((l) => l.map((e) => { const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].map((r) => Math.round(r.top))).size; }));
      expect(n.length, `at ${w}px`).toBeGreaterThan(0);
      expect(n.every((x) => x === 1), `at ${w}px: ${n}`).toBe(true);
      const out = await page.locator('.t1-code:visible').evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.querySelector('.t1-code-copy')!.getBoundingClientRect().right > e.getBoundingClientRect().right).length);
      expect(out, `Copy code at ${w}px`).toBe(0);
    }
  });

  test('Larger: Victory Lap\'s three 5 km times each keep their words inside their button', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await open(page, VL, []);
    await page.evaluate(`selectEvent(_evOf(allSessions()[0]))`);
    await page.locator('#tab-register .mm-reg-foot').getByRole('button', { name: 'Continue' }).click();
    const b = page.locator('.vl-t5 .toggle-btn');
    await expect(b).toHaveCount(3);
    expect(await b.evaluateAll((l) => l.every((e) => { const g = document.createRange(); g.selectNodeContents(e); const t = g.getBoundingClientRect(), x = e.getBoundingClientRect(); return t.left >= x.left && t.right <= x.right; }))).toBe(true);
  });

  test('Larger on a computer: the Account menu beside the page cuts no value', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await rider(page, { fs: '130', fx: { 'rpc:customer_emergency': [{ emergency_name: 'Pal Longname Two', emergency_phone: '+966551112222', emergency_relation: 'friend' }] } });
    await expect(page.locator('#acc-r-emergency')).toContainText('Pal Longname Two');
    expect(await page.locator('#tab-account .acc-menu :is(.acc-row-v,.acc-row-t)').evaluateAll((l) => l.filter((e) => (e as HTMLElement).offsetWidth && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent))).toEqual([]);
  });

  test('the language list is never taller than the screen: its first language is on it, the last one a scroll away', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await rider(page, { lang: 'ar', fs: '130' });
    await page.waitForFunction(`S.lang==='ar'&&_langLoaded('ar')`);
    await page.locator('#acc-lang-btn').click();
    const m = page.locator('.pay-menu-popup'), o = m.locator('.pay-menu-opt');
    await expect(m).toBeVisible();
    await expect.poll(async () => Math.round((await m.boundingBox())!.y)).toBeGreaterThanOrEqual(7);
    expect((await o.first().boundingBox())!.y).toBeGreaterThanOrEqual(8);
    const box = (await m.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(640);
    await o.last().scrollIntoViewIfNeeded();
    await expect(o.last()).toBeInViewport({ ratio: 0.9 });
    await expect(m).toBeVisible();
  });
});

test.describe('@customer:account Privacy Notice row', () => {
  test('a row beside Download my data opens the notice and asks nothing; closing it puts the focus back on the row', async ({ page }) => {
    const writes: string[] = [];
    await rider(page, { fx: { 'rpc:customer_my_export': { ok: true } } });
    page.on('request', (r) => { if (r.method() !== 'GET' && /\/rpc\/(customer_set|customer_consent|customer_ride_news)/.test(r.url())) writes.push(r.url()); });
    const row = page.locator('#acc-pv-btn');
    await expect(row).toBeVisible();
    await expect(row.locator('.acc-row-t')).toHaveText('Privacy Notice');
    await expect(page.locator('#acc-md-btn')).toBeVisible();
    await expect(page.locator('#acc-md-btn + #acc-pv-btn')).toHaveCount(1);
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await row.click();
    const box = page.locator('#privacy-backdrop .pv-box');
    await expect(box.locator('#pv-title')).toHaveText('Privacy Notice');
    await expect(box.locator('input, .btn-primary')).toHaveCount(0); // nothing to tick, nothing to accept
    await page.keyboard.press('Escape');
    await expect(page.locator('#privacy-backdrop')).toHaveCount(0);
    await expect(row).toBeFocused();
    expect(writes).toEqual([]);
  });

  test('the row is there without Download my data too, on a phone and on a computer, in Arabic', async ({ page }) => {
    await rider(page, { lang: 'ar' });
    await page.waitForFunction(`S.lang==='ar'&&t('privacyNotice')==='إشعار الخصوصية'`);
    await page.evaluate(`renderAccount()`);
    await expect(page.locator('#acc-md-btn')).toBeHidden();
    await expect(page.locator('#acc-pv-btn .acc-row-t')).toHaveText('إشعار الخصوصية');
    await expect(page.locator('#acc-pv-btn')).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator('#acc-pv-btn')).toBeVisible();
  });
});
