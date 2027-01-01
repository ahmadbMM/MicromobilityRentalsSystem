import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';
import { onIphone, otherPhone } from './helpers/iphone';

// The member card (2027-01-01, migration 20270101150000): at the top of a Community Member's account and nobody else's, and the account page a scan of it opens at the desk. Invented people; the Functions are stubbed.
const CODE = 'MMM-0123456789abcdef';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const bodies = (page: Page, fn: string) => {
  const out: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/rpc/' + fn)) out.push(r.postDataJSON()); });
  return out;
};
const next = { id: '2099-03-07', session_date: '2099-03-07', event_kind: 'community', ride_kind: 'saturday', title: 'Saturday Social Ride', bike_slots: '{"_time":"06:00 - 06:30"}' };
const MEMBER = { ok: true, code: CODE, member: true, card: 'member', name: 'Sara Ahmed', rides: 12, title: { en: 'Night Rider', ar: 'راكبة الليل' }, since: '2026-09', next };
const NOT = { ok: true, member: false };
const gone = { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function' } };

test.describe('@customer the card on the account page', () => {
  async function account(page: Page, card: unknown, lang = 'en', more: Record<string, unknown> = {}, member = true) {
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [{ id: 'c1', name: 'Sara Ahmed', email: 'sara@example.com', phone: '+966551876215', gender: 'female' }],
      'rpc:community_member': member, 'rpc:customer_my_titles': { ok: true, member, hidden: false, shown: null, titles: [] }, 'rpc:customer_member_card': card, ...more });
    const asked = bodies(page, 'customer_member_card');
    await loginCustomer(page, { id: 'c1', name: 'Sara Ahmed' });
    await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('account')`);
    return asked;
  }
  const card = (page: Page) => page.locator('#mcd-host .mcd');

  test('a member: the green card with level, title, the month they joined and the next ride; the code fills the screen', async ({ page }) => {
    const asked = await account(page, MEMBER);
    await expect(card(page)).toHaveCSS('background-color', 'rgb(4, 92, 56)');
    await expect(card(page)).toContainText('Community Member');
    for (const [k, v] of [['Level', 'Pro'], ['Title', 'Night Rider'], ['Member since', /Sept? 2026/], ['Next ride', 'Sat 7 Mar · 6 AM']] as const) await expect(card(page).locator('dl > div', { hasText: k })).toContainText(v);
    expect(asked).toEqual([{ p_id: 'c1', p_token: 'tok-spec' }]);
    await page.evaluate('_accRowsPaint();_accRowsPaint()');
    await expect(card(page)).toHaveCount(1);
    expect(asked).toHaveLength(1); // not asked again within the minute
    const code = card(page).getByRole('button', { name: 'Card QR code' });
    await expect(code).toHaveAttribute('data-qr', CODE);
    await code.click();
    await expect(page.locator('#qr-full .cu-qr-box')).toHaveAttribute('data-qr', CODE);
    await page.keyboard.press('Escape');
    await expect(page.locator('#qr-full')).toHaveCount(0);
  });
  test('a narrow phone: no horizontal scroll, and buttons a thumb can hit', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await account(page, { ...MEMBER, title: null, since: null, next: null });
    await expect(card(page)).toContainText('No ride booked');
    await expect(card(page)).not.toContainText('Member since');
    expect(await page.evaluate('document.documentElement.scrollWidth-innerWidth')).toBeLessThanOrEqual(0);
    for (const b of await page.locator('.mcd-a button:visible').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
  test('not a member: no card and no empty space; one who left loses the card this phone kept', async ({ page }) => {
    await page.addInitScript((d) => { if (!sessionStorage.getItem('put')) { sessionStorage.setItem('put', '1'); localStorage.setItem('mm_mcard', JSON.stringify({ id: 'c1', d })); } }, MEMBER);
    const asked = await account(page, NOT, 'en', {}, false);
    await expect.poll(() => asked.length).toBe(1);
    await expect(page.locator('#mcd-host')).toBeHidden();
    await expect(card(page)).toHaveCount(0);
    expect(await page.evaluate(`localStorage.getItem('mm_mcard')`)).toBeNull();
  });
  test('Arabic: the words and the title in Arabic', async ({ page }) => {
    await account(page, MEMBER, 'ar');
    await expect(card(page)).toContainText('عضو المجتمع');
    await expect(card(page)).toContainText('راكبة الليل');
    await expect(page.locator('#mcd-x')).toHaveText('استبدال البطاقة');
  });
  for (const [what, answer] of [['a database without the migration', gone], ['one that gives no code', { ok: true, member: true }]] as const) {
    test(`${what}: no card and no empty space`, async ({ page }) => {
      await account(page, answer);
      await expect(page.locator('#mcd-host')).toBeHidden();
      await expect(card(page)).toHaveCount(0);
    });
  }
  test('kept on this phone: it opens with no internet, another account never sees it, signing out forgets it', async ({ page }) => {
    await account(page, MEMBER);
    await expect(card(page)).toBeVisible();
    await page.evaluate(`S._mcd=null;Object.defineProperty(navigator,'onLine',{get:()=>false,configurable:true});renderAccount()`);
    await expect(card(page)).toContainText('Sara Ahmed');
    await page.evaluate(`localStorage.setItem('mm_mcard',JSON.stringify({id:'c2',d:{code:'MMM-ffffffffffffffff',card:'member',name:'Someone Else',rides:1}}));S._mcd=null;renderAccount()`);
    await expect(card(page)).toHaveCount(0);
    await page.evaluate(`localStorage.setItem('mm_mcard','{}');doLogout()`);
    await expect.poll(() => page.evaluate(`localStorage.getItem('mm_mcard')`)).toBeNull();
  });
  test('Replace my card asks first, then shows the new code; a refusal is said', async ({ page }) => {
    await account(page, MEMBER, 'en', { 'rpc:customer_card_replace': { ...MEMBER, code: 'MMM-aaaaaaaaaaaaaaaa' } });
    const sent = bodies(page, 'customer_card_replace'), box = card(page).locator('.cu-qr-box');
    await page.locator('#mcd-x').click();
    const ask = page.locator('#confirm-modal [role="dialog"]');
    await expect(ask).toContainText('Replace your card?');
    await ask.getByRole('button', { name: 'Cancel' }).click();
    expect(sent).toHaveLength(0);
    await page.locator('#mcd-x').click();
    await ask.getByRole('button', { name: 'Replace', exact: true }).click();
    await expect(box).toHaveAttribute('data-qr', 'MMM-aaaaaaaaaaaaaaaa');
    expect(sent).toEqual([{ p_id: 'c1', p_token: 'tok-spec' }]);
    await page.route('**/rpc/customer_card_replace', (r) => r.fulfill({ json: { ok: false, error: 'busy' } }));
    await page.locator('#mcd-x').click();
    await ask.getByRole('button', { name: 'Replace', exact: true }).click();
    await expect(page.getByText('You have replaced your card several times today.')).toBeVisible();
    await expect(box).toHaveAttribute('data-qr', 'MMM-aaaaaaaaaaaaaaaa');
  });
  test('Community has its row, which opens the card', async ({ page }) => {
    await account(page, MEMBER, 'en', { 'rpc:hub_feed': { ok: true, member: true, me: {}, staff: [], posts: [] } });
    await page.evaluate(`setCustTab('members')`);
    await page.locator('#hub-body .hub-mcd').click();
    await expect(card(page)).toBeVisible();
    expect(await page.evaluate('S.custTab')).toBe('account');
  });

  for (const [ua, name, url, words] of [[IPHONE, 'Apple', '/api/wallet-pass', 'Add to Apple Wallet'], [ANDROID, 'Google', '/api/google-wallet', 'Add to Google Wallet']] as const) {
    test.describe(name, () => {
      test.use({ userAgent: ua, viewport: { width: 390, height: 844 } });
      test('the card goes into Wallet', async ({ page }, info) => {
        test.skip(name === 'Google' && onIphone(info), 'the way out to Google Wallet is not a page WebKit lets the test stand in for, and no iPhone takes it');
        await page.route('**/api/google-wallet?ready', (r) => r.fulfill({ json: { ok: true } }));
        let sent: Record<string, unknown> | null = null;
        await page.route(`**${url}`, (r) => { sent = r.request().postDataJSON(); return r.fulfill(name === 'Apple' ? { contentType: 'application/vnd.apple.pkpass', body: 'x' } : { json: { ok: true, url: 'http://localhost:9/save' } }); });
        await account(page, MEMBER);
        const add = page.locator('#mcd-w');
        await expect(add).toHaveText(words);
        if (name === 'Google') await page.route('http://localhost:9/**', (r) => r.fulfill({ body: 'saved' }));
        await add.click();
        await expect.poll(() => sent).toEqual({ customerId: 'c1', token: 'tok-spec', member: true, lang: 'en' });
        if (name === 'Google') await page.waitForURL('http://localhost:9/save');
        else await expect(add).toHaveText(words);
      });
    });
  }
  test('no Apple Wallet and Google Wallet not set up: the card without a Wallet button', async ({ page }, info) => {
    await otherPhone(page, info);
    await page.route('**/api/google-wallet?ready', (r) => r.fulfill({ status: 501, json: { ok: false } }));
    await account(page, MEMBER);
    await page.waitForFunction('_gwReady===false');
    await expect(card(page)).toBeVisible();
    await expect(page.locator('#mcd-w')).toHaveCount(0);
  });
});

test.describe('@staff the card on the scanners', () => {
  const ksa = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const row = { id: 'aaaa11pmuqqt0b9', session_id: ksa, session_day: 'Saturday', session_date: ksa, queue_num: 13, name: 'Rana Rider', phone: '', customer_id: 'c1', status: 'waiting', paid: true, pay_method: 'card', price: 57.5, type_preference: 'Road', size: 'S', registered_at: '2026-01-01T10:00:00Z', waiver_version: '2026-10-01', waiver_at: '2026-01-01T10:00:00Z' };
  async function staff(page: Page, role: string, answer: unknown, more: Record<string, unknown> = {}) {
    await stubSupabase(page, { sessions: [{ id: ksa, day: 'Saturday', session_date: ksa, capacity: 50, status: 'open', created_at: 1, bike_slots: '{"_time":"21:00 - 23:00"}' }], queue_entries: [row], bikes: [], 'rpc:staff_member_card': answer, 'rpc:staff_card_view': gone, ...more });
    await unlockStaff(page);
    await page.addInitScript((r) => { localStorage.setItem('cq_role', r); localStorage.setItem('cq_scan_multi', '0'); }, role);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('S.dataLoaded===true');
  }
  const scan = (page: Page) => page.evaluate(`_onScanPayload('${CODE}')`);

  test('the desk: the card opens the member’s booking of the day, as its ticket does', async ({ page }) => {
    const asked = bodies(page, 'staff_member_card');
    await staff(page, 'admin', { ok: true, known: true, ref: 'MMC-13-aaaa11' });
    await page.evaluate(`S.staffTab='queue';renderStaffQueue();openScanModal()`);
    await expect(page.locator('#scan-msg')).toContainText(/camera/i, { timeout: 15000 });
    await scan(page);
    await expect(page.locator('#checkin-modal [role="dialog"]')).toContainText('Rana Rider');
    expect(asked).toEqual([{ p_code: '0123456789abcdef' }]);
  });
  for (const [what, answer, words] of [['no booking today says so', { ok: true, known: true, ref: null }, 'No booking for this ticket'], ['no answer says to try again', gone, 'Could not load. Try again.']] as const) {
    test(`the desk: ${what}`, async ({ page }) => {
      await staff(page, 'admin', answer);
      await page.evaluate(`S.staffTab='queue';renderStaffQueue();openScanModal()`);
      await expect(page.locator('#scan-msg')).toContainText(/camera/i, { timeout: 15000 });
      await scan(page);
      await expect(page.locator('#scan-msg')).toContainText(words);
    });
  }
  test('the door: the same, scanned or typed', async ({ page }) => {
    await staff(page, 'door', { ok: true, known: true, ref: 'MMC-13-aaaa11' });
    await expect(page.locator('#door-page h1')).toHaveText('Door check-in');
    await page.locator('#zg-q').fill(CODE);
    await page.locator('#zg-q').press('Enter');
    await expect(page.locator('#door-page')).toContainText('Rana Rider');
  });
  test('the card of someone who left the community says so and opens nothing', async ({ page }) => {
    await staff(page, 'door', { ok: true, known: true, ended: true, ref: null });
    await page.locator('#zg-q').fill(CODE);
    await page.locator('#zg-q').press('Enter');
    await expect(page.getByText('This card has ended. Its holder is no longer a Community Member.').first()).toBeVisible();
    await expect(page.locator('#door-page')).not.toContainText('Rana Rider');
  });
  test('a replaced card says so, on the desk and at the door', async ({ page }) => {
    await staff(page, 'door', { ok: true, known: true, replaced: true, ref: null });
    await page.locator('#zg-q').fill(CODE);
    await page.locator('#zg-q').press('Enter');
    await expect(page.getByText('This card was replaced. Ask for the new one.').first()).toBeVisible();
  });

  // The account behind a card (src/js/staff/mcard.js)
  const day = (n: number) => new Date(Date.parse(ksa + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const bk = (o: Record<string, unknown>) => ({ id: 'x', sid: ksa, date: ksa, num: 1, name: 'Rana Rider', status: 'waiting', type: 'Road', size: 'S', bike: null, paid: false, friend: false, note: null, ...o });
  const view = (o: Record<string, unknown> = {}) => ({ ok: true, known: true, today: ksa, ref: 'MMC-13-aaaa11', id: 'c1', card: { ...MEMBER, ok: undefined, code: undefined, name: 'Rana Rider', next: undefined },
    usual: { type: 'Road', size: 'S', bike: null, pref: null, height: 168 }, bookings: [bk({ id: 'nx', date: day(7), sid: day(7), num: 4 }), bk({ id: row.id, num: 13 }), bk({ id: 'fr', num: 14, name: 'Huda Friend', friend: true }), bk({ id: 'pa', date: day(-9), sid: day(-9), num: 2, status: 'done' })],
    lockers: [], orders: [{ kind: 'merch', no: 'K-77' }], sales: [{ name: 'Gloves', sum: 45 }], notes: [{ body: 'Prefers a light bike', by: 'Desk', at: '2026-12-30T10:00:00Z' }], points: 5, no_waiver: true, no_contact: true, badges: 2, scans: [{ at: '2026-12-31T18:00:00Z', by: 'Desk' }], ...o });
  const CUST = { customers: [{ id: 'c1', name: 'Rana Rider', phone: '+966551876215', email: 'rana@example.com', height: 168, type_preference: 'Road', created_at: '2026-01-01T00:00:00Z' }] };
  const box = (page: Page) => page.locator('#mcv [role="dialog"]');
  const open = async (page: Page, v: unknown, more: Record<string, unknown> = {}, role = 'admin') => {
    await staff(page, role, { ok: true, known: true, ref: 'MMC-13-aaaa11' }, { ...CUST, 'rpc:staff_card_view': v, ...more });
    await page.evaluate(`S.staffTab='queue';renderStaffQueue()`);
    await scan(page);
    await expect(box(page)).toBeVisible();
  };

  test('the desk sees the account: today first, what is unpaid and missing, past behind a button', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, view());
    const b = box(page);
    await expect(b.locator('.mcv-chip')).toHaveText('Community Member');
    await expect(b.locator('.mcv-due')).toContainText('Gloves');
    await expect(b.locator('.mcv-due b')).toContainText('SAR 45');
    await expect(b.locator('.mcv-warn li')).toHaveText(['No waiver yet', 'No emergency contact on this account yet.']);
    for (const w of ['Prefers a light bike', 'Ready for pickup: K-77', 'Upcoming (1)', 'Road S', '168', 'Friend: Huda Friend']) await expect(b).toContainText(w);
    await expect(b.locator('.mcv-s').first().locator('li')).toHaveCount(2);
    const past = b.locator('#mcv-past');
    await expect(past).toHaveAttribute('aria-expanded', 'false');
    await past.click();
    await expect(b.locator('#mcv-past + .mcv-l li')).toHaveCount(1);
    await b.locator('#mcv-log').click();
    await expect(b.locator('#mcv-log + dl')).toContainText('Desk');
    expect(await b.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    await page.keyboard.press('Escape');
    await expect(b).toHaveCount(0);
  });
  test('Check in opens that booking’s check-in, and the camera comes back when the page is closed', async ({ page }) => {
    await staff(page, 'frontdesk', null, { ...CUST, 'rpc:staff_card_view': view() });
    await page.evaluate(`S.staffTab='queue';renderStaffQueue();openScanModal()`);
    await expect(page.locator('#scan-msg')).toContainText(/camera/i, { timeout: 15000 });
    await scan(page);
    await expect(box(page)).toBeVisible();
    await expect(page.locator('#scan-video')).toHaveCount(0);
    await box(page).getByRole('button', { name: 'Close' }).last().click();
    await expect(page.locator('#scan-video')).toHaveCount(1);
    await page.evaluate('closeScanModal(false);_scanLastTxt="";_scanBackAt=0');
    await scan(page);
    await box(page).getByRole('button', { name: 'Check in', exact: true }).first().click();
    await expect(page.locator('#checkin-modal [role="dialog"]')).toContainText('Rana Rider');
    await expect(box(page)).toHaveCount(0);
  });
  test('Add product fills Sales with the customer, keeps another customer’s sale, and comes back', async ({ page }) => {
    await open(page, view());
    const asked = bodies(page, 'staff_card_view');
    await page.evaluate(`S._ctCustId='c9';S._ctCust='Someone';S._ctCart=[{name:'Water',price:3,qty:1,pay:'paid',cat:'Other'}]`);
    await page.locator('#mcv-sale').click();
    await expect(page.locator('#tab-cashier')).toBeVisible();
    await expect(page.locator('#tab-cashier .sl-linked')).toBeVisible();
    expect(await page.evaluate(`[S._ctCustId,S._ctCust,S._ctCart.length,S._ctHeld[0].custId,S._ctHeld[0].lines.length]`)).toEqual(['c1', 'Rana Rider', 0, 'c9', 1]);
    await page.getByRole('button', { name: 'Back to the member card' }).click();
    await expect(box(page)).toBeVisible();
    expect(asked).toEqual([{ p_code: '0123456789abcdef', p_peek: true }]); // read again, not another scan
  });
  test('Add locker opens the doors for today’s booking, else a rental in the customer’s name', async ({ page }) => {
    const lk = { lockers: [{ id: 'l1', code: 'L1', status: 'available' }], locker_rentals: [] };
    await open(page, view(), lk);
    await page.locator('#mcv-lock').click();
    await expect.poll(() => page.evaluate('S._lkAs&&S._lkAs.id')).toBe(row.id);
    await page.evaluate('_lkAssignClose()');
    await expect(box(page)).toBeVisible({ timeout: 8000 }); // the page is back once the doors are closed
    await page.evaluate(`S._mcvP.d.bookings=[]`);
    await page.locator('#mcv-lock').click();
    await expect(page.locator('#lk-rent .lk-rent-picked')).toContainText('Rana Rider');
  });
  test('no booking today: Book onto today’s ride opens the walk-in with the customer in it', async ({ page }) => {
    await open(page, view({ bookings: [], card: { ...MEMBER, title: null, since: null, name: 'Rana Rider' } }));
    await expect(box(page).locator('.mcv-chip')).toHaveText('Community Member');
    await expect(box(page)).toContainText('No booking today.');
    await box(page).getByRole('button', { name: /Book onto today's ride/ }).click();
    await expect(page.locator('#walkin-modal #wi-name')).toHaveValue('Rana Rider');
    expect(await page.evaluate('S._wiCustId')).toBe('c1');
  });
  for (const [what, was] of [['a first-names desk', `S._piiMin=true`], ['the door', `S.staffRole='door'`], ['an open check-in', `S._ciId='${row.id}'`]]) {
    test(`${what} gets the booking of the day, never the account`, async ({ page }) => {
      await staff(page, 'admin', { ok: true, known: true, ref: 'MMC-13-aaaa11' }, { ...CUST, 'rpc:staff_card_view': view() });
      const asked = bodies(page, 'staff_card_view'), old = bodies(page, 'staff_member_card');
      await page.evaluate(was);
      await scan(page);
      await expect.poll(() => old.length).toBe(1);
      expect(asked).toHaveLength(0);
      await expect(box(page)).toHaveCount(0);
    });
  }
});
