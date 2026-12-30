import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, waitForSb } from './helpers/supabase';

// Create account in three short screens (the owner's picks of 2026-12-30): You, Sign-in details, Safety, the same eleven
// answers, under the bar the booking steps use. Continue checks its own screen; Back keeps what was typed. The new
// password shows as typed until its eye is tapped, and turns to dots as the form is sent. The half-filled form, and the
// ride a link named, wait on the device for 12 hours. Every screen fits a computer's window. Invented names and numbers.

const J = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
type Db = { exists?: (e: string, p: string) => boolean; signup?: () => { status: number; body: unknown }; calls: { fn: string; body: Record<string, string> }[]; pwType: string[] };
async function boot(page: Page, over: Partial<Db> = {}, path = '/signup', lang = 'en', until: 'load' | 'commit' = 'load') {
  const db: Db = { calls: [], pwType: [], ...over };
  await stubSupabase(page, { sessions: [], bikes: [], 'rpc:customer_set_emergency': true });
  await page.route(/\/rest\/v1\/rpc\/(customer_exists|customer_signup|customer_set_emergency2?)(\?|$)/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...J, 'access-control-allow-headers': '*' } });
    const fn = r.request().url().split('/rpc/')[1].split('?')[0], body = r.request().postDataJSON() || {};
    if (fn === 'customer_signup') db.pwType.push(await page.evaluate(`(document.getElementById('a-pwd')||{}).type||''`) as string); // the box as the request leaves
    db.calls.push({ fn, body });
    if (fn === 'customer_exists') return r.fulfill({ status: 200, headers: J, body: JSON.stringify(!!db.exists?.(body.p_email, body.p_phone)) });
    if (fn === 'customer_signup') {
      const a = db.signup ? db.signup() : { status: 200, body: [{ id: body.p_id, session_token: 'tok-new' }] };
      return r.fulfill({ status: a.status, headers: J, body: JSON.stringify(a.body) });
    }
    return r.fulfill({ status: 200, headers: J, body: 'true' });
  });
  await page.addInitScript((l) => { if (!localStorage.getItem('cq_lang')) localStorage.setItem('cq_lang', l); }, lang);
  await page.goto(path, { waitUntil: until });
  await waitForSb(page);
  await expect(page.locator('#su-prog .cu-prog')).toBeVisible();
  return db;
}
const go = (page: Page) => page.locator('#auth-form .auth-submit');
const bar = (page: Page) => page.locator('#su-prog .cu-prog');
const made = (db: Db) => db.calls.filter((c) => c.fn === 'customer_signup');
// A screen that has just opened takes no Continue for 0.6 s unless something was done on it (the second tap of a double tap).
const read = (page: Page) => page.waitForFunction('Date.now()-(S._suAt||0)>=600');
async function one(page: Page) { await page.fill('#a-first', 'Sample'); await page.fill('#a-last', 'Rider'); await page.click('#sgn-female'); }
async function two(page: Page, pwd = 'Bike2026x') { await page.fill('#a-phone', '0501234567'); await page.fill('#a-email', 'sample@example.com'); await page.fill('#a-pwd', pwd); }
async function three(page: Page) {
  await page.fill('#a-height', '170'); await page.fill('#su-em-name', 'Other Person'); await page.fill('#su-em-phone', '0507654321');
  await page.selectOption('#su-em-rel', { index: 1 }); await page.click('#su-ack-box');
}

test.describe('@customer:auth Create account in three screens', () => {
  test('You, Sign-in details, Safety: Continue checks its own screen, Back keeps what was typed, and the account is made on the last', async ({ page }) => {
    const db = await boot(page);
    // the first screen: the name and the gender, nothing else
    await expect(bar(page)).toHaveAttribute('aria-label', 'Step 1 of 3');
    await expect(bar(page).locator('.cu-step-lbl')).toHaveText('You');
    await expect(page.locator('#a-last, #sgn-row')).toHaveCount(2);
    for (const id of ['a-phone', 'a-email', 'a-pwd', 'a-height', 'su-em-name', 'su-ack']) await expect(page.locator('#' + id), id).toBeHidden();
    await expect(go(page)).toHaveText('Continue');
    await expect(page.locator('#su-back')).toBeHidden();
    await go(page).click();                                         // nothing typed: this screen's three, and only they
    await expect(page.locator('#auth-form .field-err')).toHaveCount(3);
    await expect(page.locator('#a-first')).toBeFocused();
    expect(await page.evaluate(`localStorage.getItem('mm_su_draft')`)).toBeNull(); // an untouched form leaves nothing on the device
    await one(page);
    await go(page).click();
    // the second: mobile, email and password together, so the phone offers to save the password
    await expect(bar(page)).toHaveAttribute('aria-label', 'Step 2 of 3');
    await expect(bar(page).locator('.cu-step-lbl')).toHaveText('Sign-in details');
    await expect(page.locator('#a-first')).toBeHidden();
    expect(await page.evaluate(`[...document.querySelectorAll('#auth-form [data-su="2"] input')].map(e=>e.id)`)).toEqual(['a-phone', 'a-email', 'a-pwd']);
    expect(await page.evaluate(`['a-phone','a-email','a-pwd'].every(i=>document.getElementById(i).form===document.getElementById('auth-form'))`)).toBe(true);
    await expect(page.locator('#auth-form .field-err')).toHaveCount(0);
    await two(page);
    await go(page).click();
    await expect(bar(page)).toHaveAttribute('aria-label', 'Step 3 of 3');
    await expect(bar(page).locator('.cu-step-lbl')).toHaveText('Safety');
    await expect(go(page)).toHaveText('Create account');
    expect(made(db)).toHaveLength(0);                               // Continue never sends the form
    // Back, twice: every box as it was, the password too
    await page.click('#su-back');
    await expect(page.locator('#a-pwd')).toBeVisible();
    await expect(page.locator('#a-pwd')).toHaveValue('Bike2026x');
    await page.click('#su-back');
    await expect(page.locator('#a-first')).toHaveValue('Sample');
    await expect(page.locator('#sgn-female')).toHaveAttribute('aria-pressed', 'true');
    await read(page); await go(page).click(); await expect(page.locator('#a-email')).toBeVisible();
    await read(page); await go(page).click(); await expect(page.locator('#a-height')).toBeVisible();
    await read(page); await go(page).click();                       // the last screen's own five
    await expect(page.locator('#auth-form [data-su="3"] .field-err')).toHaveCount(5);
    await three(page);
    await go(page).click();
    await expect.poll(() => page.evaluate(`!!getSession()`)).toBe(true);
    expect(made(db)).toHaveLength(1);
    expect(made(db)[0].body).toMatchObject({ p_name: 'Sample Rider', p_email: 'sample@example.com', p_phone: '+966501234567', p_pwd: 'Bike2026x', p_height: 170, p_gender: 'female' });
    expect(db.calls.filter((c) => c.fn === 'customer_set_emergency').map((c) => c.body.p_phone)).toEqual(['+966507654321']);
    expect(db.calls.filter((c) => c.fn === 'customer_set_emergency2')).toHaveLength(0);
  });

  test('a double tap on Continue opens one screen, and says nothing on it', async ({ page }) => {
    await boot(page);
    await one(page);
    await go(page).dblclick();
    await expect(page.locator('#a-pwd')).toBeVisible();
    await read(page);
    await expect(bar(page)).toHaveAttribute('aria-label', 'Step 2 of 3');
    await expect(page.locator('#auth-form .field-err')).toHaveCount(0);
    await expect(page.locator('#auth-err')).toHaveText('');
  });

  test('an email that has an account is said on the second screen, before the third; a refusal of the request opens the screen of its box', async ({ page }) => {
    let taken = true;
    const db = await boot(page, { exists: (e) => taken && !!e, signup: () => ({ status: 400, body: { code: '22023', message: 'WEAK_PASSWORD', details: null, hint: null } }) });
    await one(page); await go(page).click();
    await two(page); await go(page).click();
    await expect(page.locator('#a-email-err')).toHaveText('An account with this email already exists.');
    await expect(page.locator('#auth-form .auth-fix')).toHaveText('Sign in');
    await expect(page.locator('#a-height')).toBeHidden();
    await expect(go(page)).toBeEnabled();
    taken = false;
    await page.fill('#a-email', 'other@example.com');
    await go(page).click();
    await expect(page.locator('#a-height')).toBeVisible();
    const asked = db.calls.filter((c) => c.fn === 'customer_exists').length;
    await three(page);
    await go(page).click();
    await expect(page.locator('#a-pwd-err')).toBeVisible();          // the server's no, at the password, on its own screen
    await expect(page.locator('#a-pwd')).toBeVisible();
    await expect(bar(page)).toHaveAttribute('aria-label', 'Step 2 of 3');
    expect(db.calls.filter((c) => c.fn === 'customer_exists').length).toBe(asked); // asked on the second screen, not again
    expect(await page.evaluate(`!!getSession()`)).toBe(false);
  });

  test('a weak signal: an unanswered "has this an account" holds Continue four seconds, not longer', async ({ page }) => {
    await boot(page);
    await page.route(/\/rpc\/customer_exists/, () => { /* never answered */ });
    await one(page); await go(page).click();
    await two(page); await go(page).click();
    await expect(go(page)).toBeDisabled();
    await expect(page.locator('#a-height')).toBeVisible({ timeout: 9000 });
    await expect(go(page)).toBeEnabled();
    await expect(page.locator('#auth-form .field-err')).toHaveCount(0);
  });

  test('an answer that comes late is dropped when the rider has gone Back or changed the email meanwhile', async ({ page }) => {
    const db = await boot(page);
    let answer = () => { /* set below */ };
    const held = () => { const p = new Promise<void>((z) => { answer = z; }); return p; };
    let wait = held(), asked = 0;
    await page.route(/\/rpc\/customer_exists/, async (r) => {
      if (r.request().method() === 'OPTIONS') return r.fallback();
      asked++; await wait;
      return r.fulfill({ status: 200, headers: J, body: JSON.stringify(r.request().postDataJSON().p_email === 'sample@example.com') });
    });
    await one(page); await go(page).click();
    await two(page); await go(page).click();
    await expect.poll(() => asked).toBe(1);
    await page.click('#su-back');                                   // Back while it is asked: the first screen stays
    answer();
    await expect(go(page)).toBeEnabled();
    await expect(page.locator('#a-first')).toBeVisible();
    await expect(bar(page)).toHaveAttribute('aria-label', 'Step 1 of 3');
    await expect(page.locator('#auth-form .field-err')).toHaveCount(0);
    wait = held();
    await read(page); await go(page).click(); await expect(page.locator('#a-email')).toBeVisible();
    await read(page); await go(page).click();
    await expect.poll(() => asked).toBe(2);
    await page.fill('#a-email', 'other@example.com');               // another email while the first is asked about
    answer();
    await expect(go(page)).toBeEnabled();
    await expect(page.locator('#a-email')).toBeVisible();
    await expect(page.locator('#auth-form .field-err')).toHaveCount(0);
    await expect(page.locator('#auth-form .auth-fix')).toHaveCount(0);
    await go(page).click();                                         // the next Continue asks about the new one
    await expect(page.locator('#a-height')).toBeVisible();
    expect(asked).toBeGreaterThan(2);
    expect(made(db)).toHaveLength(0);
  });

  test('two taps on Continue while its code is still loading open one screen, and say nothing on it', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, '__riderPartsNow', { get: () => false, set: () => { /* the suite's stub */ } }));
    let open = () => { /* set below */ };
    const gate = new Promise<void>((z) => { open = z; });
    await page.route('**/rider-parts/signin.js*', async (r) => { await gate; await r.continue(); });
    await boot(page, {}, '/signup', 'en', 'commit');                // the held file holds the page's load event too
    await one(page);
    await go(page).click();
    await go(page).click();
    await expect(page.locator('#a-first')).toBeVisible();
    open();
    await expect(page.locator('#a-pwd')).toBeVisible();
    await read(page);
    await expect(bar(page)).toHaveAttribute('aria-label', 'Step 2 of 3');
    await expect(page.locator('#auth-form .field-err')).toHaveCount(0);
  });

  test('the new password shows as typed until its eye is tapped, and is dots as the form is sent; Sign in keeps its dots', async ({ page }) => {
    const db = await boot(page);
    await one(page); await go(page).click();
    const pw = page.locator('#a-pwd'), eye = page.locator('#auth-form .pw-eye');
    await expect(pw).toHaveAttribute('type', 'text');
    await expect(pw).toHaveAttribute('autocomplete', 'new-password');
    await expect(eye).toHaveAttribute('aria-pressed', 'true');
    await expect(eye).toHaveAttribute('aria-label', 'Hide password');
    await eye.click();
    await expect(pw).toHaveAttribute('type', 'password');
    await page.evaluate(`setLang('ar')`);                           // drawn again: the rider's choice stays
    await expect(pw).toHaveAttribute('type', 'password');
    await page.evaluate(`setLang('en')`);
    await eye.click();
    await expect(pw).toHaveAttribute('type', 'text');
    await two(page); await go(page).click();
    await three(page); await go(page).click();
    await expect.poll(() => made(db).length).toBe(1);
    expect(db.pwType).toEqual(['password']);
    await page.evaluate(`doLogout();switchAuthMode('login')`);
    await expect(page.locator('#a-pwd')).toHaveAttribute('type', 'password');
    await expect(page.locator('#auth-form .pw-eye')).toHaveAttribute('aria-pressed', 'false');
  });

  test('a refused request shows the password again as it was typed', async ({ page }) => {
    const db = await boot(page, { signup: () => ({ status: 400, body: { code: '22023', message: 'BAD_INPUT', details: 'email', hint: null } }) });
    await one(page); await go(page).click();
    await two(page); await go(page).click();
    await three(page); await go(page).click();
    await expect(page.locator('#a-email-err')).toBeVisible();
    expect(db.pwType).toEqual(['password']);
    await expect(page.locator('#a-pwd')).toHaveAttribute('type', 'text');
    await expect(page.locator('#auth-form .pw-eye')).toHaveAttribute('aria-pressed', 'true');
  });

  test('the phone’s Back goes a screen back, and never past what this visit has reached', async ({ page }) => {
    await boot(page);
    await one(page); await go(page).click();
    await two(page); await go(page).click();
    await expect(page.locator('#a-height')).toBeVisible();
    await page.goBack();
    await expect(page.locator('#a-pwd')).toBeVisible();
    await expect(page.locator('#a-pwd')).toHaveValue('Bike2026x');
    expect(new URL(page.url()).pathname).toBe('/signup');
    await page.goBack();
    await expect(page.locator('#a-first')).toBeVisible();
    await expect(page.locator('#a-first')).toHaveValue('Sample');
    await page.goForward();
    await expect(page.locator('#a-pwd')).toBeVisible();
    await page.reload();                                            // a reload opens the screen it was left on, the password to be typed again
    await waitForSb(page);
    await expect(page.locator('#a-pwd')).toBeVisible();
    await expect(page.locator('#a-pwd')).toHaveValue('');
    await expect(page.locator('#a-first')).toHaveValue('Sample');
    await expect(bar(page)).toHaveAttribute('aria-label', 'Step 2 of 3');
    await page.click('#su-back');                                   // and Back from there is the first screen
    await expect(page.locator('#a-first')).toBeVisible();
  });

  test('Arabic: the three screens are named, the bar counts, and Back stands before Continue', async ({ page }) => {
    await boot(page, {}, '/signup', 'ar');
    await expect(bar(page)).toHaveAttribute('aria-label', 'الخطوة 1 من 3');
    await expect(bar(page).locator('.cu-step-lbl')).toHaveText('معلوماتك الشخصية');
    await one(page); await go(page).click();
    await expect(bar(page).locator('.cu-step-lbl')).toHaveText('بيانات تسجيل الدخول');
    await expect(go(page)).toHaveText('متابعة');
    await expect(page.locator('#su-back')).toHaveText('رجوع');
    const x = await page.evaluate(`['su-back','su-go'].map(i=>document.getElementById(i).getBoundingClientRect().left)`) as number[];
    expect(x[0]).toBeGreaterThan(x[1]);                             // right to left: Back at the start edge
    await two(page); await go(page).click();
    await expect(bar(page).locator('.cu-step-lbl')).toHaveText('السلامة');
    await expect(go(page)).toHaveText('إنشاء حساب');
    expect(await page.evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`)).toBe(true);
  });

  for (const lang of ['en', 'ar']) {
    test(`on a computer every screen is seen whole, without scrolling (${lang})`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await boot(page, {}, '/signup', lang);
      await page.evaluate(`LIVE_HOSTS.push(location.hostname);document.body.classList.add('no-staff-entry');renderAuthModal()`); // as riders meet it: no Staff Access under the form
      const fits = () => page.evaluate(`(()=>{const b=document.querySelector('#auth-modal .auth-backdrop'),g=document.getElementById('su-go').getBoundingClientRect();return b.scrollHeight<=b.clientHeight+1&&g.bottom<=innerHeight;})()`);
      expect(await fits(), 'You').toBe(true);
      await one(page); await go(page).click(); await expect(page.locator('#a-pwd')).toBeVisible();
      expect(await fits(), 'Sign-in details').toBe(true);
      await two(page); await go(page).click(); await expect(page.locator('#a-height')).toBeVisible();
      expect(await fits(), 'Safety').toBe(true);
      // the contact's number and the relationship share a row there, under the name; Tab follows what is seen
      const y = await page.evaluate(`['su-em-phone','su-em-rel','su-em-name'].map(i=>Math.round(document.getElementById(i).getBoundingClientRect().top))`) as number[];
      expect(y[0]).toBe(y[1]);
      expect(y[2]).toBeLessThan(y[0]);
      expect(await page.evaluate(`[...document.querySelectorAll('#auth-form [data-su="3"] :is(input,select)')].map(e=>e.id)`)).toEqual(['a-height', 'su-em-name', 'su-em-cc', 'su-em-phone', 'su-em-rel']);
    });
  }
});

test.describe('@customer:auth a half-filled Create account form waits on the device', () => {
  const LINK = JSON.stringify({ ev: 'jcc', session: null });
  const draft = (ageMs: number, k: (string | null)[] = [null, null]) => JSON.stringify({ at: Date.now() - ageMs, g: 'female', v: { 'a-first': 'Sample', 'a-last': 'Rider', 'a-email': 'sample@example.com', 'a-cc': '+966', 'a-phone': '050 123 4567', 'a-height': '170', 'su-em-name': 'Other Person', 'a-pwd': 'never kept' }, k });

  test('for 12 hours, in a new tab too, with the ride a link named; never the password nor the ticks', async ({ page, context }) => {
    await boot(page);
    await page.evaluate((l) => sessionStorage.setItem('cq_open_event', l), LINK); // a ride's link opened signed out
    await one(page); await go(page).click();
    await two(page);
    const kept = JSON.parse(await page.evaluate(`localStorage.getItem('mm_su_draft')`) as string);
    expect(kept.v).toMatchObject({ 'a-first': 'Sample', 'a-last': 'Rider', 'a-email': 'sample@example.com' });
    expect(JSON.stringify(kept)).not.toContain('Bike2026x');
    expect(kept.k[0]).toBe(LINK);
    expect(Math.abs(Date.now() - kept.at)).toBeLessThan(60_000);
    // another tab of the same browser: the form as it was left, and the ride waits there too
    const tab = await context.newPage();
    await boot(tab);
    await expect(tab.locator('#a-first')).toHaveValue('Sample');
    await expect(tab.locator('#a-pwd')).toBeVisible();              // the screen it was left on
    await expect(bar(tab)).toHaveAttribute('aria-label', 'Step 2 of 3');
    await expect(tab.locator('#a-email')).toHaveValue('sample@example.com');
    await expect(tab.locator('#sgn-female')).toHaveAttribute('aria-pressed', 'true');
    await expect(tab.locator('#a-pwd')).toHaveValue('');
    await expect(tab.locator('#su-ack')).toHaveAttribute('aria-checked', 'false');
    await expect.poll(() => tab.evaluate(`sessionStorage.getItem('cq_open_event')`)).toBe(LINK);
  });

  test('older than 12 hours it is gone from the device at the next visit, whatever page opens', async ({ page }) => {
    await page.addInitScript((d) => { if (!sessionStorage.getItem('spec_once')) { sessionStorage.setItem('spec_once', '1'); localStorage.setItem('mm_su_draft', d); } }, draft(12 * 3600e3 + 60_000, [LINK, null]));
    await stubSupabase(page, { sessions: [], bikes: [] });
    await page.goto('/');                                           // the sign-in page, not Create account
    await waitForSb(page);
    expect(await page.evaluate(`localStorage.getItem('mm_su_draft')`)).toBeNull();
    await page.evaluate(`switchAuthMode('signup')`);
    await expect(page.locator('#a-first')).toHaveValue('');
    expect(await page.evaluate(`sessionStorage.getItem('cq_open_event')`)).toBeNull();
  });

  test('eleven hours old it is still there; a sign-in on the device takes it away', async ({ page }) => {
    await page.addInitScript((d) => { if (!sessionStorage.getItem('spec_once')) { sessionStorage.setItem('spec_once', '1'); localStorage.setItem('mm_su_draft', d); } }, draft(11 * 3600e3));
    await boot(page);
    await expect(page.locator('#a-first')).toHaveValue('Sample');
    await expect(page.locator('#a-pwd')).toHaveValue('');           // a password in the kept text is never put back
    await page.evaluate(`setSession({id:'c7',name:'Other Rider',session_token:'t'})`);
    expect(await page.evaluate(`localStorage.getItem('mm_su_draft')`)).toBeNull();
  });
});
