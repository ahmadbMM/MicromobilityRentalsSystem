import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The sign-in page says why a try was refused, at the box it is about, with the one button that helps; Create account
// catches a number under the wrong country and a misspelt email, keeps what was typed, and leads to Sign in when the
// account exists (2026-12-27; rider part 'signin', migration 20261227100000). Invented names and numbers.

const J = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
type Db = { login?: (id: string) => unknown[] | 'LOCKED'; why?: (id: string) => unknown; whyDown?: 'absent' | 'net'; hold?: Partial<Record<string, Promise<void>>>; exists?: (e: string, p: string) => boolean; calls: { fn: string; body: Record<string, string> }[] };
async function boot(page: Page, over: Partial<Db> = {}, path = '/', lang = 'en') {
  const db: Db = { calls: [], ...over };
  await stubSupabase(page, { sessions: [], bikes: [] });
  await page.route(/\/rest\/v1\/rpc\/(customer_login|customer_login_why|customer_exists|customer_signup)(\?|$)/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...J, 'access-control-allow-headers': '*' } });
    const fn = r.request().url().split('/rpc/')[1].split('?')[0], body = r.request().postDataJSON() || {};
    db.calls.push({ fn, body });
    if (db.hold?.[fn]) await db.hold[fn];
    const say = (v: unknown, status = 200) => r.fulfill({ status, headers: J, body: JSON.stringify(v) });
    if (fn === 'customer_login') {
      const v = db.login ? db.login(body.p_identifier) : [];
      return v === 'LOCKED' ? say({ code: 'P0001', message: 'LOCKED' }, 400) : say(v);
    }
    if (fn === 'customer_login_why') {
      if (db.whyDown === 'net') return r.abort();
      if (db.whyDown === 'absent') return say({ code: 'PGRST202', message: 'Could not find the function' }, 404);
      return say(db.why ? db.why(body.p_identifier) : { ok: false });
    }
    if (fn === 'customer_exists') return say(!!db.exists?.(body.p_email, body.p_phone));
    return say([{ id: body.p_id, session_token: 'tok-new' }]);
  });
  await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  await page.goto(path);
  await waitForSb(page);
  return db;
}
async function tryIn(page: Page, id: string, pwd = 'Wrong2026') {
  await page.fill('#a-identifier', id);
  await page.fill('#a-pwd', pwd);
  await page.locator('#auth-form .auth-submit').click();
  await expect(page.locator('#auth-form .auth-submit')).toBeEnabled();
}
const asked = (db: Db, fn: string) => db.calls.filter((c) => c.fn === fn).map((c) => c.body.p_identifier);
const fix = (page: Page) => page.locator('#auth-form .auth-fix');
const plain = async (page: Page, sel: string) => ((await page.locator(sel).textContent()) || '').replace(/[\u2066-\u2069]/g, '');

test.describe('@customer:auth why a sign-in was refused', () => {
  test('no account: said at the first box, and Create account takes the number over', async ({ page }) => {
    const db = await boot(page, { why: () => ({ ok: true, why: 'none', until: null, n: 1 }) });
    await tryIn(page, '050 123 4567');
    expect(await plain(page, '#a-identifier-err')).toBe('No account has 050 123 4567.');
    await expect(page.locator('#a-pwd-err')).toHaveCount(0);
    await expect(page.locator('#auth-err')).toHaveText('');
    expect(asked(db, 'customer_login_why')).toEqual(['+966501234567']);
    await expect(fix(page)).toHaveText('Create account');
    await fix(page).click();
    await expect(page.locator('.auth-title')).toHaveText('Create account');
    await expect(page.locator('#a-phone')).toHaveValue('050 123 4567');
    await expect(page.locator('#a-cc')).toHaveValue('+966');
    await expect(page.locator('#a-phone-err')).toHaveCount(0);
  });

  test('no account under the picked country, and by email', async ({ page }) => {
    await boot(page, { why: () => ({ ok: true, why: 'none', n: 1 }) });
    await page.fill('#a-identifier', '0101 234 5678');
    await page.selectOption('#a-lcc', '+20');
    await page.fill('#a-pwd', 'Wrong2026');
    await page.locator('#auth-form .auth-submit').click();
    await expect(page.locator('#a-identifier-err')).toBeVisible();
    expect(await plain(page, '#a-identifier-err')).toBe('No account has +20 0101 234 5678.');
    await fix(page).click();
    await expect(page.locator('#a-cc')).toHaveValue('+20');
    await page.locator('.auth-switch').click();
    await tryIn(page, 'Sara@example.com');
    expect(await plain(page, '#a-identifier-err')).toBe('No account has Sara@example.com.');
    await fix(page).click();
    await expect(page.locator('#a-email')).toHaveValue('Sara@example.com');
  });

  test('a wrong password: at its box, the text stays; the WhatsApp button from the second time, with what was typed', async ({ page }) => {
    await boot(page, { why: () => ({ ok: true, why: 'pwd', until: null, n: 1 }) });
    await tryIn(page, 'sara@example.com');
    await expect(page.locator('#a-pwd-err')).toHaveText('That password is not right.');
    await expect(page.locator('#a-pwd')).toHaveValue('Wrong2026');
    await expect(page.locator('#a-pwd')).toBeFocused();
    await expect(fix(page)).toHaveCount(0);
    await tryIn(page, 'sara@example.com', 'Wrong2027');
    await expect(page.locator('#a-pwd-err')).toHaveCount(1);
    await expect(fix(page)).toHaveCount(1);
    await expect(fix(page)).toHaveText('Get a new password on WhatsApp');
    const href = decodeURIComponent((await fix(page).getAttribute('href')) || '');
    expect(href).toContain('https://wa.me/966579543997?text=');
    expect(href).toMatch(/\nsara@example\.com$/);
    expect((await fix(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.fill('#a-identifier', 'noor@example.com'); // somebody else: the answer was not about them
    await expect(fix(page)).toHaveCount(0);
    await expect(page.locator('#a-pwd-err')).toHaveCount(0);
  });

  test('the server has counted a second try: the button at once; a password never set too; a shared number: the email', async ({ page }) => {
    const says: Record<string, unknown> = { 'a@example.com': { ok: true, why: 'pwd', n: 2 }, 'b@example.com': { ok: true, why: 'nopwd', n: 1 }, '+966501234567': { ok: true, why: 'shared', n: 1 } };
    await boot(page, { why: (id) => says[id] });
    await tryIn(page, 'a@example.com');
    await expect(fix(page)).toHaveText('Get a new password on WhatsApp');
    await tryIn(page, 'b@example.com');
    await expect(page.locator('#a-pwd-err')).toHaveText('This account has no password yet.');
    await expect(fix(page)).toHaveText('Get a new password on WhatsApp');
    await tryIn(page, '0501234567');
    await expect(page.locator('#a-identifier-err')).toHaveText('Sign in with your email.');
    await expect(fix(page)).toHaveCount(0);
  });

  test('locked: the time in Saudi hours, by email and by number; a locked network has no button', async ({ page }) => {
    let net = false;
    await boot(page, { login: (id) => (id.includes('@') ? 'LOCKED' : []), why: () => ({ ok: true, why: 'locked', until: '2026-12-27T18:41:20+00:00', n: 8, ...(net ? { net: true } : {}) }) });
    for (const id of ['sara@example.com', '0501234567']) {
      await tryIn(page, id);
      expect(await plain(page, '#a-pwd-err')).toBe('Too many tries. Try again at 9:42 PM.');
      await expect(fix(page)).toHaveText('Get a new password on WhatsApp');
    }
    net = true;
    await tryIn(page, 'sara@example.com');
    await expect(page.locator('#a-pwd-err')).toContainText('9:42 PM');
    await expect(fix(page)).toHaveCount(0);
  });

  for (const how of ['absent', 'net', 'cannot say', 'a word it does not know'] as const) {
    test(`the server ${how}: the one sentence of before, never a guess`, async ({ page }) => {
      await boot(page, how === 'absent' || how === 'net' ? { whyDown: how } : { why: () => (how === 'cannot say' ? { ok: false } : { ok: true, why: 'archived' }) });
      await tryIn(page, 'sara@example.com');
      await expect(page.locator('#auth-err')).toHaveText('Those sign-in details aren’t right. Try again.');
      await expect(page.locator('#a-identifier-err,#a-pwd-err,.auth-fix')).toHaveCount(0);
    });
  }

  test('a mobile with a 0 of its own is tried once more as it was saved before, and signs in', async ({ page }) => {
    const db = await boot(page, { login: (id) => (id === '+225748291536' ? [{ id: 'c1', name: 'Spec Rider', email: 's@example.com', phone: id, session_token: 't' }] : []) });
    await page.fill('#a-identifier', '+225 07 48 29 15 36');
    await page.fill('#a-pwd', 'Bike2026x');
    await page.locator('#auth-form .auth-submit').click();
    await expect.poll(() => page.evaluate(`!!getSession()`)).toBe(true);
    expect(asked(db, 'customer_login')).toEqual(['+2250748291536', '+225748291536']);
    expect(asked(db, 'customer_login_why')).toEqual([]);
  });

  test('Arabic: the message, the button and the time', async ({ page }) => {
    await boot(page, { why: () => ({ ok: true, why: 'locked', until: '2026-12-27T18:41:20+00:00', n: 8 }) }, '/', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await tryIn(page, 'sara@example.com');
    expect(await plain(page, '#a-pwd-err')).toContain('9:42\u00a0م'); // the mark stays with its hour (2026-12-30)
    await expect(fix(page)).toHaveText('طلب كلمة مرور جديدة على واتساب');
  });
});

// A promise opened by hand: what the server is still thinking about.
function gate() { let open = () => {}; const p = new Promise<void>((r) => { open = r; }); return { p, open }; }
async function press(page: Page, id: string, pwd = 'Wrong2026') {
  await page.fill('#a-identifier', id);
  await page.fill('#a-pwd', pwd);
  await page.locator('#auth-form .auth-submit').click();
}
const quiet = async (page: Page) => {
  await expect(page.locator('#auth-err')).toHaveText('');
  await expect(page.locator('#auth-modal .field-err,#auth-modal .auth-fix')).toHaveCount(0);
};

test.describe('@customer:auth an answer that comes late', () => {
  for (const why of ['none', 'pwd', 'cannot say'] as const) {
    test(`${why}: nothing of it on Create account, which is sent at once, nor on Forgot`, async ({ page }) => {
      const g = gate();
      const db = await boot(page, { hold: { customer_login_why: g.p }, why: () => (why === 'cannot say' ? { ok: false } : { ok: true, why, n: 1 }), exists: () => true });
      await press(page, 'sara@example.com');
      await expect.poll(() => asked(db, 'customer_login_why').length).toBe(1);
      await page.locator('.auth-switch').click();
      await expect(page.locator('#auth-form .auth-submit')).toBeEnabled();
      await fill(page);
      await page.locator('#a-height').focus();
      g.open();
      await page.waitForTimeout(400);
      await quiet(page);
      await expect(page.locator('#a-height')).toBeFocused();
      await page.click('#su-ack-box');
      await page.locator('#auth-form .auth-submit').click();
      await expect(page.locator('#a-email-err')).toHaveText('An account with this email already exists.');
    });
  }

  test('Create account is sent while the sign-in is still unanswered, and the old try neither frees its button nor lets anyone in', async ({ page }) => {
    const login = gate(), ex = gate();
    const db = await boot(page, { hold: { customer_login: login.p, customer_exists: ex.p }, login: () => [{ id: 'c1', name: 'Spec Rider', email: 'sara@example.com', phone: '+966501234567', session_token: 't' }] });
    await press(page, 'sara@example.com');
    await expect.poll(() => asked(db, 'customer_login').length).toBe(1);
    await page.locator('.auth-switch').click();
    await fill(page);
    await page.click('#su-ack-box');
    await page.locator('#auth-form .auth-submit').click();
    await expect.poll(() => db.calls.filter((c) => c.fn === 'customer_exists').length).toBe(1);
    login.open();
    await page.waitForTimeout(400);
    await expect(page.locator('#auth-form .auth-submit')).toBeDisabled();
    expect(await page.evaluate(`!!getSession()`)).toBe(false);
    await expect(page.locator('.auth-title')).toHaveText('Create account');
    ex.open();
    await expect.poll(() => page.evaluate(`(getSession()||{}).email`)).toBe('sample@example.com');
  });

  test('Forgot works at once and stays clean', async ({ page }) => {
    const g = gate();
    await boot(page, { hold: { customer_login_why: g.p }, why: () => ({ ok: true, why: 'pwd', n: 1 }) });
    await press(page, 'sara@example.com');
    await page.locator('.cu-forgot-link').click();
    await expect(page.locator('#a-pwd')).toHaveCount(0);
    await expect(page.locator('#a-identifier')).toHaveValue('sara@example.com'); // carried over, for the message to staff
    g.open();
    await page.waitForTimeout(400);
    await expect(page.locator('#auth-err')).toHaveText('');
    await expect(page.locator('#auth-modal .auth-fix')).toHaveCount(0);
  });

  for (const why of ['none', 'pwd'] as const) {
    test(`${why}: another email typed meanwhile is not blamed, and can be tried at once`, async ({ page }) => {
      const g = gate();
      const db = await boot(page, { hold: { customer_login_why: g.p }, why: (id) => ({ ok: true, why: id.startsWith('sara') ? why : 'nopwd', n: 1 }) });
      await press(page, 'sara@example.com');
      await expect.poll(() => asked(db, 'customer_login_why').length).toBe(1);
      await expect(page.locator('#auth-form .auth-submit')).toBeDisabled();
      await page.fill('#a-identifier', 'noor@example.com');
      await expect(page.locator('#auth-form .auth-submit')).toBeEnabled();
      g.open();
      await page.waitForTimeout(400);
      await quiet(page);
      await expect(page.locator('#a-identifier')).toBeFocused();
      await page.locator('#auth-form .auth-submit').click();
      await expect(page.locator('#a-pwd-err')).toHaveText('This account has no password yet.');
      expect(asked(db, 'customer_login')).toEqual(['sara@example.com', 'noor@example.com']);
    });
  }

  test('no answer: the plain sentence within about four seconds, and the late one does not paint over it', async ({ page }) => {
    const g = gate();
    await boot(page, { hold: { customer_login_why: g.p }, why: () => ({ ok: true, why: 'pwd', n: 1 }) });
    await press(page, 'sara@example.com');
    await expect(page.locator('#auth-err')).toHaveText('Those sign-in details aren’t right. Try again.', { timeout: 5500 });
    await expect(page.locator('#auth-form .auth-submit')).toBeEnabled();
    g.open();
    await page.waitForTimeout(400);
    await expect(page.locator('#auth-err')).toHaveText('Those sign-in details aren’t right. Try again.');
    await expect(page.locator('#a-pwd-err')).toHaveCount(0);
  });

  test('rider parts not loaded up front: asked for at the first letter; a file that hangs costs four seconds, not thirty', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, '__riderPartsNow', { get: () => false, set: () => {} }));
    let files = 0;
    const g = gate();
    await page.route('**/rider-parts/signin.js*', async (r) => { files++; await g.p; await r.continue(); });
    const db = await boot(page, { why: () => ({ ok: true, why: 'pwd', n: 1 }) });
    expect(files).toBe(0);
    await page.fill('#a-identifier', 'sara@example.com');
    await expect.poll(() => files).toBe(1);
    await press(page, 'sara@example.com');
    await expect(page.locator('#auth-err')).toHaveText('Those sign-in details aren’t right. Try again.', { timeout: 5500 });
    await expect(page.locator('#auth-form .auth-submit')).toBeEnabled();
    g.open();
    await page.waitForTimeout(500);
    expect(asked(db, 'customer_login_why')).toEqual([]); // the old try asks nothing any more
    await expect(page.locator('#a-pwd-err')).toHaveCount(0);
    await press(page, 'sara@example.com');
    await expect(page.locator('#a-pwd-err')).toHaveText('That password is not right.');
    expect(files).toBe(1);
  });
});

// Create account is three screens (2026-12-30): each box is typed on its own, and the helper ends on the last one, where
// the tick and Create account are. screen() opens one without Continue's checks.
const SCREEN: Record<string, number> = { 'a-first': 1, 'a-last': 1, 'a-phone': 2, 'a-email': 2, 'a-pwd': 2 };
const screen = (page: Page, n: number) => page.evaluate(`_suShow(${n})`);
async function fill(page: Page, over: Record<string, string> = {}) {
  const v: Record<string, string> = { 'a-first': 'Sample', 'a-last': 'Rider', 'a-phone': '0501234567', 'a-email': 'sample@example.com', 'a-pwd': 'Bike2026x', 'a-height': '170', 'su-em-name': 'Other Person', 'su-em-phone': '0507654321', ...over };
  for (const n of [1, 2, 3]) {
    await screen(page, n);
    for (const [id, x] of Object.entries(v)) if ((SCREEN[id] || 3) === n) await page.fill('#' + id, x);
    if (n === 1) await page.click('#sgn-male');
  }
  await page.selectOption('#su-em-rel', { index: 1 });
}

test.describe('@customer:auth Create account helps', () => {
  test('an Egyptian mobile under +966: which country, Egypt first, the digits stay; no other country is judged', async ({ page }) => {
    await boot(page, {}, '/signup');
    await screen(page, 2);
    await page.fill('#a-phone', '01012345678');
    await page.locator('#a-email').focus();
    await expect(page.locator('#a-phone-err')).toHaveText('Not a Saudi mobile.');
    await expect(fix(page)).toHaveText('Which country?');
    await fix(page).click();
    await expect(page.locator('.cpk-opt').first()).toContainText('+20');
    expect(await page.evaluate(`document.querySelector('.cpk-list').scrollTop`)).toBe(0);
    await page.locator('.cpk-opt').first().click();
    await expect(page.locator('#a-cc')).toHaveValue('+20');
    await expect(page.locator('#a-phone')).toHaveValue('010 123 45678');
    await expect(page.locator('#a-phone-err')).toHaveCount(0);
    await expect(fix(page)).toHaveCount(0);
  });

  test('the form is not sent with it, and a Saudi mobile passes however it is written', async ({ page }) => {
    const db = await boot(page, {}, '/signup');
    await fill(page, { 'a-phone': '01012345678' });
    await page.click('#su-ack-box');
    await page.locator('#auth-form .auth-submit').click();
    await expect(page.locator('#a-phone-err')).toHaveText('Not a Saudi mobile.');
    await expect(fix(page)).toHaveText('Which country?');
    expect(db.calls.filter((c) => c.fn === 'customer_signup')).toHaveLength(0);
    for (const ok of ['0501234567', '501234567', '+966 50 123 4567', '٠٥٠١٢٣٤٥٦٧']) {
      await page.fill('#a-phone', ok);
      await page.locator('#a-email').focus();
      await page.waitForTimeout(350);
      await expect(page.locator('#a-phone-err')).toHaveCount(0);
    }
  });

  test('Tab reaches Which country? and Did you mean, and Enter presses them', async ({ page }) => {
    await boot(page, {}, '/signup');
    await screen(page, 2);
    await page.fill('#a-phone', '01012345678');
    await page.locator('#a-pwd').focus();
    await expect(fix(page)).toHaveText('Which country?');
    await page.locator('#a-phone').focus();
    await page.keyboard.press('Tab');
    await expect(fix(page)).toBeFocused();
    await page.waitForTimeout(350);
    await expect(fix(page)).toBeFocused();
    await expect(page.locator('#a-phone-err')).toHaveText('Not a Saudi mobile.');
    await page.fill('#a-phone', '0501234567');
    await page.fill('#a-email', 'sample@gmial.com');
    await page.locator('#a-pwd').focus();
    await expect(fix(page)).toBeVisible();
    await page.locator('#a-email').focus();
    await page.keyboard.press('Tab');
    await expect(fix(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#a-email')).toHaveValue('sample@gmail.com');
  });

  for (const [box, taken, msg] of [['#a-email', (e: string) => !!e, 'An account with this email already exists.'], ['#a-phone', (_e: string, p: string) => !!p, 'An account with this phone number already exists.']] as const) {
    test(`${box} has an account: the message stays with its Sign in button until the box changes`, async ({ page }) => {
      await boot(page, { exists: taken }, '/signup');
      await fill(page);
      await page.click('#su-ack-box');
      await page.locator('#auth-form .auth-submit').click();
      await expect(page.locator(box + '-err')).toHaveText(msg);
      await expect(fix(page)).toHaveText('Sign in');
      await page.keyboard.press('Tab');
      await expect(fix(page)).toBeFocused();
      await expect(page.locator(box)).toBeVisible();          // said on the screen that holds the box
      await page.locator('#a-pwd').click();
      await page.waitForTimeout(350);
      await expect(page.locator(box + '-err')).toHaveText(msg);
      await page.fill('#a-pwd', '');
      await page.locator('#auth-form .auth-submit').click(); // Continue, refused for another box
      await expect(page.locator('#a-pwd-err')).toBeVisible();
      await expect(page.locator(box + '-err')).toHaveText(msg);
      await page.fill(box, box === '#a-email' ? 'other@example.com' : '0501234568');
      await expect(page.locator(box + '-err')).toHaveCount(0);
      await expect(fix(page)).toHaveCount(0);
    });
  }

  test('a misspelt email is asked about, one tap corrects it, and it never blocks', async ({ page }) => {
    const db = await boot(page, {}, '/signup');
    await fill(page, { 'a-email': 'sample@gmial.com' });
    await screen(page, 2);
    await page.locator('#a-pwd').focus();
    await expect(fix(page)).toBeVisible();
    expect(await plain(page, '#auth-form .auth-fix')).toBe('Did you mean sample@gmail.com?');
    await expect(page.locator('#a-email-err')).toHaveCount(0);
    await fix(page).click();
    await expect(page.locator('#a-email')).toHaveValue('sample@gmail.com');
    await expect(fix(page)).toHaveCount(0);
    await page.fill('#a-email', 'sample@gmial.com');
    await screen(page, 3);
    await page.click('#su-ack-box');
    await page.locator('#auth-form .auth-submit').click();
    await expect.poll(() => db.calls.filter((c) => c.fn === 'customer_signup').map((c) => c.body.p_email)).toEqual(['sample@gmial.com']);
  });

  test('what was typed survives a reload, never the password nor the ticks; it goes when the account is made', async ({ page }) => {
    await boot(page, {}, '/signup');
    await fill(page, { 'a-phone': '0101 234 5678' });
    await screen(page, 2);
    await page.selectOption('#a-cc', '+20');
    await screen(page, 3);
    await page.click('#su-ack-box');
    // on the device, not in the tab (2026-12-30): it is there for 12 hours, in a new tab too
    expect(await page.evaluate(`localStorage.getItem('mm_su_draft')`)).not.toContain('Bike2026x');
    expect(await page.evaluate(`sessionStorage.getItem('mm_su_draft')`)).toBeNull();
    await page.reload();
    await waitForSb(page);
    await expect(page.locator('#a-first')).toHaveValue('Sample');
    await expect(page.locator('#a-cc')).toHaveValue('+20');
    await expect(page.locator('#a-phone')).toHaveValue(/^010 ?1/);
    await expect(page.locator('#a-height')).toHaveValue('170');
    await expect(page.locator('#su-em-name')).toHaveValue('Other Person');
    await expect(page.locator('#sgn-male')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#a-pwd')).toHaveValue('');
    await expect(page.locator('#su-ack')).not.toBeChecked();
    // left on the last screen: it opens on the second, where the password is typed again
    await expect(page.locator('#a-pwd')).toBeVisible();
    await expect(page.locator('#a-height')).toBeHidden();
    await page.fill('#a-pwd', 'Bike2026x');
    await page.locator('#auth-form .auth-submit').click();
    await expect(page.locator('#a-height')).toBeVisible();
    await page.click('#su-ack-box');
    await page.locator('#auth-form .auth-submit').click();
    await expect.poll(() => page.evaluate(`!!getSession()`)).toBe(true);
    expect(await page.evaluate(`localStorage.getItem('mm_su_draft')`)).toBeNull();
    await page.evaluate(`localStorage.setItem('mm_su_draft',JSON.stringify({at:Date.now(),g:'',v:{'a-first':'Left'}}));doLogout()`);
    expect(await page.evaluate(`localStorage.getItem('mm_su_draft')`)).toBeNull();
  });

  test('the account exists: Sign in with it filled in, and the way back keeps the form', async ({ page }) => {
    await boot(page, { exists: (_e, p) => p === '+201012345678' }, '/signup');
    await fill(page, { 'a-phone': '01012345678' });
    await screen(page, 2);
    await page.selectOption('#a-cc', '+20');
    await screen(page, 3);
    await page.click('#su-ack-box');
    await page.locator('#auth-form .auth-submit').click();
    await expect(page.locator('#a-phone-err')).toHaveText('An account with this phone number already exists.');
    await expect(fix(page)).toHaveText('Sign in');
    await fix(page).click();
    await expect(page.locator('.auth-title')).toHaveText('Sign in');
    await expect(page.locator('#a-identifier')).toHaveValue('010 123 45678');
    await expect(page.locator('#a-lcc')).toHaveValue('+20');
    await page.locator('.auth-switch').click();
    await expect(page.locator('#a-first')).toHaveValue('Sample');
    await expect(page.locator('#a-cc')).toHaveValue('+20');
  });

  test('a number with its own 0 is saved whole, and an account that has it without the 0 is found', async ({ page }) => {
    const db = await boot(page, { exists: (_e, p) => p === '+2261234567' }, '/signup');
    await fill(page, { 'a-phone': '01234567' });
    await screen(page, 2);
    await page.selectOption('#a-cc', '+226');
    await screen(page, 3);
    await page.click('#su-ack-box');
    await page.locator('#auth-form .auth-submit').click();
    await expect(page.locator('#a-phone-err')).toBeVisible();
    expect(db.calls.filter((c) => c.fn === 'customer_exists' && c.body.p_phone).map((c) => c.body.p_phone)).toEqual(['+22601234567', '+2261234567']);
  });

  test('boxes: password, sign-in name, height in any digits, and a password past 72 bytes is refused aloud', async ({ page }) => {
    await boot(page);
    const at = (id: string) => page.evaluate((i) => { const e = document.getElementById(i)!; return ['autocapitalize', 'autocorrect', 'spellcheck', 'autocomplete', 'name', 'maxlength'].map((a) => e.getAttribute(a)); }, id);
    expect(await at('a-pwd')).toEqual(['none', 'off', 'false', 'current-password', 'current-password', null]);
    await page.locator('.auth-switch').click();
    expect(await at('a-pwd')).toEqual(['none', 'off', 'false', 'new-password', 'new-password', null]);
    expect((await at('a-email'))[3]).toBe('username');
    expect((await at('a-cc'))[3]).toBe('tel-country-code');
    await screen(page, 3);
    await page.locator('#a-height').pressSequentially('١٧a٠');
    await expect(page.locator('#a-height')).toHaveValue('170');
    await screen(page, 2);
    await page.fill('#a-pwd', 'é'.repeat(37)); // 74 bytes
    await page.locator('#a-email').focus();
    await expect(page.locator('#a-pwd-err')).toHaveText('This password is too long. Use a shorter one.');
    await page.fill('#a-pwd', 'aB3'.repeat(24)); // 72
    await page.locator('#a-email').focus();
    await expect(page.locator('#a-pwd-err')).toHaveCount(0);
  });
});

const MERCH = { open: true, ktri_open: false, items: [{ key: 'tee', name: 'Tee', price: 165, member_price: 132, sizes: ['M'], stock: {} }], look: {} };
const BOOKING = { id: 'q1', customer_id: 'c1', session_id: 's1', name: 'Spec Rider', status: 'done', type_preference: 'Hybrid', joined_at: '2026-12-01T10:00:00Z' };
async function shop(page: Page, bookings: unknown[], signedIn: boolean) {
  await stubSupabase(page, { sessions: [], bikes: [], 'rpc:merch_public': MERCH, queue_entries: bookings, 'rpc:my_bookings': bookings });
  if (signedIn) await loginCustomer(page);
}
const popped = (page: Page) => page.locator('#mch-pop .mch-pop');

test.describe('@customer:auth a calm sign-in page', () => {
  for (const [w, h] of [[390, 844], [320, 568]]) {
    test(`no pop-up before sign-in; the collection's card under the button, on the first screen, moving nothing (${w})`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await shop(page, [], false);
      let open = () => {}; const held = new Promise<void>((r) => { open = r; });
      await page.route('**/rpc/merch_public*', async (r) => { if (r.request().method() === 'POST' || r.request().method() === 'GET') await held; return r.fallback(); });
      await page.goto('/');
      await expect(page.locator('#auth-form .auth-submit')).toBeVisible();
      await page.evaluate(() => document.body.classList.add('no-staff-entry')); // as on experiences.micromobility.sa: no staff link
      await page.evaluate(() => (document as unknown as { fonts: { ready: Promise<unknown> } }).fonts.ready);
      const at = () => page.evaluate(() => ['.auth-title', '#a-identifier', '#a-pwd', '#auth-form .auth-submit'].map((s) => document.querySelector(s)!.getBoundingClientRect().top));
      const before = await at();
      open();
      const card = page.locator('#mch-auth .mch-card');
      await expect(card).toBeVisible();
      expect(await at()).toEqual(before);
      const b = (await card.boundingBox())!, s = (await page.locator('#auth-form .auth-submit').boundingBox())!;
      expect(b.y).toBeGreaterThan(s.y + s.height);
      // Since 30 December 2026 the form is one row taller (Mobile / Email above the box): on a 568 px screen the card
      // begins on the first screen and ends 54 px under it; from 667 px up it is whole.
      if (h > 568) expect(b.y + b.height).toBeLessThanOrEqual(h); else expect(b.y).toBeLessThan(h);
      await page.waitForTimeout(600);
      await expect(popped(page)).toHaveCount(0);
      await page.locator('.auth-switch').click();
      await expect(page.locator('#auth-modal .mch-card')).toHaveCount(0);
      await page.waitForTimeout(300);
      await expect(popped(page)).toHaveCount(0);
    });
  }

  test('signed in: not before a booking, then once on the next visit; not for whoever closed it signed out', async ({ page }) => {
    await shop(page, [], true);
    await page.goto('/');
    await waitForSb(page);
    await expect(page.locator('#land-events .mch-card')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(popped(page)).toHaveCount(0);
    // the first booking, made now: this visit stays quiet
    await page.evaluate(`S.queue=[{id:'q1',customerId:'c1',sessionId:'s1',name:'Spec Rider',status:'waiting'}];_fbpArm(S.queue);renderLandingAvail()`);
    await page.waitForTimeout(400);
    await expect(popped(page)).toHaveCount(0);
    await stubSupabase(page, { sessions: [], bikes: [], 'rpc:merch_public': MERCH, queue_entries: [BOOKING], 'rpc:my_bookings': [BOOKING] });
    await page.evaluate(`localStorage.setItem('mm_merch_pop:device','1')`);
    await page.reload();
    await waitForSb(page);
    await page.waitForTimeout(500);
    await expect(popped(page)).toHaveCount(0);
    await page.evaluate(`localStorage.removeItem('mm_merch_pop:device')`);
    await page.reload();
    await waitForSb(page);
    await expect(popped(page)).toBeVisible();
    expect(await page.evaluate(`localStorage.getItem('mm_merch_pop:c1')`)).toBe('1');
  });
});
