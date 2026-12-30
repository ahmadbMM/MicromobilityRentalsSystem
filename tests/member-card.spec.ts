import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';
import { onIphone, otherPhone } from './helpers/iphone';

// The member card for Wallet in the app (2026-12-25, migration 20261228130000): its tile on the account page, and its code on
// the staff scanners. Invented people; the Functions are stubbed.
const CODE = 'MMM-0123456789abcdef';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const bodies = (page: Page, fn: string) => {
  const out: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/rpc/' + fn)) out.push(r.postDataJSON()); });
  return out;
};
const gone = { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function' } };

test.describe('@customer the tile on the account page', () => {
  async function account(page: Page, card: unknown, lang = 'en') {
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [{ id: 'c1', name: 'Sara Ahmed', email: 'sara@example.com', phone: '+966551876215', gender: 'female' }],
      'rpc:community_member': true, 'rpc:customer_my_titles': { ok: true, member: true, hidden: false, shown: null, titles: [] }, 'rpc:customer_member_card': card });
    const asked = bodies(page, 'customer_member_card');
    await loginCustomer(page, { id: 'c1', name: 'Sara Ahmed' });
    await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('account')`);
    await expect(page.locator('#acc-t-satinv')).toBeVisible();
    return asked;
  }
  const tile = (page: Page) => page.locator('#acc-t-mcard');

  for (const [ua, name, url] of [[IPHONE, 'Apple', '/api/wallet-pass'], [ANDROID, 'Google', '/api/google-wallet']] as const) {
    test.describe(name, () => {
      test.use({ userAgent: ua, viewport: { width: 390, height: 844 } });
      test('a member is offered the card once the database has it, and a tap asks for it', async ({ page }, info) => {
        test.skip(name === 'Google' && onIphone(info), 'the way out to Google Wallet is not a page WebKit lets the test stand in for, and no iPhone takes it');
        await page.route('**/api/google-wallet?ready', (r) => r.fulfill({ json: { ok: true } }));
        let sent: Record<string, unknown> | null = null;
        await page.route(`**${url}`, (r) => { sent = r.request().postDataJSON(); return r.fulfill(name === 'Apple' ? { contentType: 'application/vnd.apple.pkpass', body: 'x' } : { json: { ok: true, url: 'http://localhost:9/save' } }); });
        const asked = await account(page, { ok: true, member: true });
        await expect(tile(page)).toHaveText('Add member card to Wallet');
        expect(asked).toEqual([{ p_id: 'c1', p_token: 'tok-spec' }]);
        await page.evaluate('_accRowsPaint();_accRowsPaint()'); // drawn again: still one, and not asked again
        await expect(tile(page)).toHaveCount(1);
        expect(asked).toHaveLength(1);
        if (name === 'Google') await page.route('http://localhost:9/**', (r) => r.fulfill({ body: 'saved' }));
        await tile(page).click();
        await expect.poll(() => sent).toEqual({ customerId: 'c1', token: 'tok-spec', member: true, lang: 'en' });
        if (name === 'Google') await page.waitForURL('http://localhost:9/save');
        else await expect(tile(page)).toHaveText('Add member card to Wallet');
      });
      test('not given one: no tile', async ({ page }) => {
        await page.route('**/api/google-wallet?ready', (r) => r.fulfill({ json: { ok: true } }));
        await account(page, { ok: true, member: false });
        await page.waitForFunction('S._mc');
        await expect(tile(page)).toHaveCount(0);
      });
    });
  }
  test.describe('an iPhone', () => {
    test.use({ userAgent: IPHONE, viewport: { width: 390, height: 844 } });
    test('before the migration nothing shows; not set up, the tile goes on the first tap', async ({ page }) => {
      await account(page, gone);
      await page.waitForFunction('S._mc');
      await expect(tile(page)).toHaveCount(0);
      await page.evaluate(`S._mc={id:'c1',on:true};_mcPaint()`);
      await page.route('**/api/wallet-pass', (r) => r.fulfill({ status: 501, json: { ok: false } }));
      await tile(page).click();
      await expect(tile(page)).toHaveCount(0);
      await page.evaluate('_accRowsPaint()');
      await expect(tile(page)).toHaveCount(0);
    });
    test('Arabic', async ({ page }) => {
      await account(page, { ok: true, member: true }, 'ar');
      await expect(tile(page)).toHaveText('إضافة بطاقة العضوية إلى Wallet');
    });
  });
  test('no Apple Wallet and Google Wallet not set up: no tile', async ({ page }, info) => {
    await otherPhone(page, info);
    await page.route('**/api/google-wallet?ready', (r) => r.fulfill({ status: 501, json: { ok: false } }));
    await account(page, { ok: true, member: true });
    await page.waitForFunction('_gwReady===false');
    await expect(tile(page)).toHaveCount(0);
    await page.evaluate('_accRowsPaint()');
    await expect(tile(page)).toHaveCount(0);
  });
});

test.describe('@staff the card on the scanners', () => {
  const ksa = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const row = { id: 'aaaa11pmuqqt0b9', session_id: ksa, session_day: 'Saturday', session_date: ksa, queue_num: 13, name: 'Rana Rider', phone: '', customer_id: 'c1', status: 'waiting', paid: true, pay_method: 'card', price: 57.5, type_preference: 'Road', size: 'S', registered_at: '2026-01-01T10:00:00Z', waiver_version: '2026-10-01', waiver_at: '2026-01-01T10:00:00Z' };
  async function staff(page: Page, role: string, answer: unknown) {
    await stubSupabase(page, { sessions: [{ id: ksa, day: 'Saturday', session_date: ksa, capacity: 50, status: 'open', created_at: 1, bike_slots: '{"_time":"21:00 - 23:00"}' }], queue_entries: [row], bikes: [], 'rpc:staff_member_card': answer });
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
});
