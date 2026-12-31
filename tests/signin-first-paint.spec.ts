import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The sign-in page as a rider first meets it (30 December 2026):
//  - on a phone that holds no sign-in the page draws the sign-in form by itself, before the app's script has come (the
//    script after #auth-modal in app.src.html). It can be typed in at once; the script keeps that very form (_pfKeep) and
//    carries out the tap made meanwhile (_pfGo). The page's form and renderAuthModal's are the same markup in every language;
//  - a two-way switch above the box, Mobile first: the number pad with the dial code beside it, or the email keyboard. The
//    device keeps the last one used (cq_idk);
//  - Forgot password names when the tech support number is answered, once staff have said (site_content
//    site.contact.supportHours), and the next time an answer comes outside those hours. Empty: the sentence of before.
// All Supabase traffic is stubbed; the names are invented.

const customer = { id: 'c31', name: 'Noura Test', email: 'noura@example.com', phone: '+966501234567', height: 165, type_preference: 'Hybrid', created_at: '2026-01-01', session_token: 'tok31' };
const LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh'];
const SUB = 'Message us on WhatsApp from the phone number on your account. We will send you a link that signs you in, and you choose a new password.';

/** The page's own form is on (the stubs turn it off for the rest of the suite). */
async function own(page: Page, fixtures = {}) {
  await page.addInitScript(() => { (window as unknown as { __noPre?: boolean }).__noPre = false; });
  await stubSupabase(page, fixtures);
}
async function lang(page: Page, l: string) {
  await page.addInitScript((x) => { localStorage.setItem('cq_lang', x); localStorage.setItem('cq_lang_pick', '1'); }, l);
}
/** The app's script waits on the way until the answer is called. */
async function held(page: Page) {
  let go: () => void = () => {};
  const gate = new Promise<void>((r) => { go = r; });
  await page.route(/\/app\.js(\?|$)/, async (route) => { await gate; await route.continue(); });
  return go;
}
async function captureRpc(page: Page, fn: string, result: unknown) {
  const calls: Record<string, unknown>[] = [];
  await page.route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), async (route) => {
    calls.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(result) });
  });
  return calls;
}
// The form's markup, less what only the script can know (the dial codes, the card under the form, Staff Access, the rain
// warning, the word of the Cancel button this page never shows).
const FORM = `(()=>{const c=document.getElementById('auth-modal').cloneNode(true);c.querySelectorAll('#a-lcc,#mch-auth,.auth-cancel-btn').forEach(e=>e.textContent='');c.querySelectorAll('.staff-access-btn,.rain-warn-tk').forEach(e=>e.remove());return c.innerHTML.replace(/>\\s+</g,'><').replace(/\\s+/g,' ').trim();})()`;
const ready = async (page: Page) => { await waitForSb(page); await page.waitForFunction('!window._pfEnd'); };

test.describe('@customer:signin the sign-in form at first paint', () => {
  test('the page draws the form before the script, and the script keeps that very form', async ({ page }) => {
    await own(page);
    const go = await held(page);
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('#auth-modal.as-page .auth-title')).toHaveText('Sign in');
    expect(await page.evaluate('typeof S')).toBe('undefined'); // the script is not here yet
    await expect(page.locator('#loading-screen')).toBeHidden();
    await expect(page.locator('#app-footer')).toBeHidden();
    await expect(page.locator('#auth-form')).toHaveAttribute('method', 'post'); // never an address that carries what was typed
    await page.evaluate(`document.getElementById('a-identifier')._own=1`);
    await page.fill('#a-identifier', '0501234567');
    await page.locator('#a-pwd').pressSequentially('Zq8x');
    go();
    await ready(page);
    // the same box, what was typed, the keyboard where it was; the dial codes have come
    expect(await page.evaluate(`[document.getElementById('a-identifier')._own,document.getElementById('a-identifier').value,document.getElementById('a-pwd').value,document.activeElement.id,document.getElementById('a-lcc').options.length>100,document.getElementById('a-lcc').value,'pre' in document.getElementById('auth-modal').dataset,S._authRenderMode,S.rememberMe]`))
      .toEqual([1, '0501234567', 'Zq8x', 'a-pwd', true, '+966', false, 'login', true]);
    await page.locator('#a-pwd').pressSequentially('Tselah');
    const calls = await captureRpc(page, 'customer_login', [customer]);
    await page.press('#a-pwd', 'Enter');
    await page.waitForFunction('document.getElementById("auth-modal").style.display==="none"');
    expect(calls.map((c) => [c.p_identifier, c.p_pwd])).toEqual([['+966501234567', 'Zq8xTselah']]);
  });

  test('the page asks for the script early, by the address its last tag asks for', async ({ page }) => {
    await own(page);
    await page.goto('/');
    await ready(page);
    const a = await page.evaluate(`(()=>{const l=document.querySelector('head link[rel="preload"][as="script"][href^="/app.js?v="]'),s=document.querySelector('script[src^="/app.js?v="]');return [l&&l.getAttribute('href')===s.getAttribute('src'),l&&l.getAttribute('fetchpriority'),l&&!l.hasAttribute('integrity')&&!s.hasAttribute('integrity')];})()`);
    expect(a).toEqual([true, 'high', true]);
  });

  test('the page and the script draw the same form in every language', async ({ browser }, testInfo) => {
    test.slow();
    const u = testInfo.project.use;
    for (const l of LANGS) {
      const ctx = await browser.newContext({ baseURL: u.baseURL, serviceWorkers: 'block', bypassCSP: true, viewport: u.viewport, userAgent: u.userAgent, isMobile: u.isMobile, hasTouch: u.hasTouch, deviceScaleFactor: u.deviceScaleFactor });
      const p = await ctx.newPage();
      await lang(p, l);
      await own(p);
      const go = await held(p);
      await p.goto('/', { waitUntil: 'commit' });
      await expect(p.locator('#a-identifier'), l).toBeVisible();
      const before = await p.evaluate(FORM);
      expect(await p.evaluate('document.documentElement.lang'), l).toBe(l);
      go();
      await ready(p);
      await p.waitForFunction(`S.lang===${JSON.stringify(l)}&&(S.lang==='en'||_langLoaded(S.lang))`);
      expect(await p.evaluate(`'pre' in document.getElementById('auth-modal').dataset`), l).toBe(false);
      const fresh = await p.evaluate(`(()=>{S._authRenderMode=null;renderAuthModal();return ${FORM};})()`);
      expect(before, l).toBe(fresh); // the two icons the page copies included
      await ctx.close();
    }
  });

  test('Sign in tapped before the script is kept and carried out; the browser never sends the form itself', async ({ page }) => {
    await own(page);
    const calls = await captureRpc(page, 'customer_login', [customer]);
    const go = await held(page);
    await page.goto('/', { waitUntil: 'commit' });
    await page.fill('#a-identifier', '0501234567');
    await page.fill('#a-pwd', 'Zq8xTselah');
    await page.locator('.auth-submit').click();
    await expect(page.locator('.auth-submit')).toBeDisabled(); // the tap is seen
    expect(new URL(page.url()).search).toBe('');
    expect(calls).toHaveLength(0);
    go();
    await page.waitForFunction('typeof S!=="undefined"&&!!S.loggedIn', undefined, { timeout: 15000 });
    expect(calls.map((c) => c.p_identifier)).toEqual(['+966501234567']);
    await page.waitForFunction('document.getElementById("auth-modal").style.display==="none"');
  });

  test('Forgot password tapped before the script opens once it is here, with what was typed; Enter in the first box moves on', async ({ page }) => {
    await own(page);
    const go = await held(page);
    await page.goto('/', { waitUntil: 'commit' });
    await page.fill('#a-identifier', '0501234567');
    await page.press('#a-identifier', 'Enter');
    expect(await page.evaluate('document.activeElement.id')).toBe('a-pwd'); // the keyboard's Next, nothing sent
    await expect(page.locator('.auth-submit')).toBeEnabled();
    await page.locator('.cu-forgot-link').click();
    await expect(page.locator('.auth-title')).toHaveText('Sign in'); // waits for the script
    go();
    await ready(page);
    await expect(page.locator('.auth-title')).toHaveText('Reset your password');
    await expect(page.locator('#a-identifier')).toHaveValue('0501234567');
  });

  test('the switch works before the script: Email opens the email keyboard, and the device keeps it', async ({ page }) => {
    await own(page);
    const go = await held(page);
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('#a-identifier')).toHaveAttribute('inputmode', 'tel');
    await expect(page.locator('#a-lcc')).toBeVisible();
    await page.locator('[data-idk="e"]').click();
    await expect(page.locator('#a-identifier')).toHaveAttribute('inputmode', 'email');
    await expect(page.locator('#a-identifier')).toHaveAttribute('placeholder', 'Email address');
    await expect(page.locator('#a-lcc')).toBeHidden();
    await expect(page.locator('[data-idk="e"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(`[localStorage.getItem('cq_idk'),document.activeElement.id]`)).toEqual(['e', 'a-identifier']);
    await page.keyboard.type('noura@example.com');
    go();
    await ready(page);
    await expect(page.locator('#a-identifier')).toHaveValue('noura@example.com');
    await expect(page.locator('[data-idk="e"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(FORM)).toBe(await page.evaluate(`(()=>{const v=document.getElementById('a-identifier').value;S._authRenderMode=null;renderAuthModal();return ${FORM};})()`));
  });

  test('a page of another build: the script draws its own form, and what was typed stays with its keyboard', async ({ page }) => {
    await own(page);
    const go = await held(page);
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('#a-identifier')).toBeVisible();
    await page.evaluate(`document.getElementById('a-identifier')._own=1;document.getElementById('auth-modal').dataset.pre='an-older-build'`);
    await page.fill('#a-identifier', '0501234567');
    await page.locator('#rm-row').click(); // a shared phone: Remember me off
    await page.locator('#a-pwd').pressSequentially('Zq8x');
    go();
    await ready(page);
    expect(await page.evaluate(`[document.getElementById('a-identifier')._own===undefined,document.getElementById('a-identifier').value,document.getElementById('a-pwd').value,document.activeElement.id,document.getElementById('a-lcc').options.length>100,document.getElementById('rm-cb').checked,S.rememberMe]`))
      .toEqual([true, '0501234567', 'Zq8x', 'a-pwd', true, false, false]);
  });

  test('a page of another build: the tap it kept is carried out on the form the script drew', async ({ page }) => {
    await own(page);
    const go = await held(page);
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('#a-identifier')).toBeVisible();
    await page.evaluate(`document.getElementById('auth-modal').dataset.pre='an-older-build'`);
    await page.fill('#a-identifier', '0501234567');
    await page.locator('.cu-forgot-link').click();
    go();
    await ready(page);
    await expect(page.locator('.auth-title')).toHaveText('Reset your password');
    await expect(page.locator('#a-identifier')).toHaveValue('0501234567');
  });

  test('a script that does not come is said in the form, and nothing stays busy', async ({ page }) => {
    await own(page);
    await page.route(/\/app\.js(\?|$)/, (r) => r.abort());
    await page.goto('/', { waitUntil: 'commit' });
    await page.fill('#a-identifier', '0501234567');
    await page.fill('#a-pwd', 'Zq8xTselah');
    await page.locator('.auth-submit').click();
    await expect(page.locator('#auth-err')).toHaveText('Something went wrong on our side. Try again in a minute.');
    await expect(page.locator('.auth-submit')).toBeEnabled();
    expect(new URL(page.url()).search).toBe('');
  });

  test('no script at all: ten seconds later the form still answers, and the browser never sends it', async ({ page }) => {
    await own(page);
    const sent: string[] = [];
    page.on('request', (r) => { if (r.isNavigationRequest()) sent.push(r.method()); });
    // it did not come; it came and could not be read
    for (const how of ['away', 'broken']) {
      await page.unroute(/\/app\.js(\?|$)/);
      await page.route(/\/app\.js(\?|$)/, (r) => (how === 'away' ? r.abort() : r.fulfill({ status: 200, contentType: 'text/javascript', body: 'function (' })));
      if (how === 'away') await page.clock.install();
      await page.goto('/', { waitUntil: 'load' });
      await page.fill('#a-identifier', '0501234567');
      await page.fill('#a-pwd', 'Zq8xTselah');
      if (how === 'broken') { // nothing says so at once: the tap waits, and the ten seconds end the wait
        await page.locator('.auth-submit').click();
        await expect(page.locator('.auth-submit')).toBeDisabled();
      }
      await page.clock.fastForward(11000);
      if (how === 'broken') await expect(page.locator('#auth-err')).toHaveText('Something went wrong on our side. Try again in a minute.');
      for (const tap of ['.auth-switch', '.auth-submit', '.cu-forgot-link']) {
        await page.evaluate(`document.getElementById('auth-err').textContent=''`);
        await page.locator(tap).click();
        await expect(page.locator('#auth-err'), how + ' ' + tap).toHaveText('Something went wrong on our side. Try again in a minute.');
        await expect(page.locator('.auth-submit')).toBeEnabled();
      }
      await page.selectOption('#lang-btn', 'fr');
      await expect(page.locator('#lang-btn')).toHaveValue('en'); // the page stays in its language, and the list says so
      await expect(page.locator('#a-identifier')).toHaveValue('0501234567');
      await expect(page.locator('#a-pwd')).toHaveValue('Zq8xTselah');
    }
    expect(sent).toEqual(['GET', 'GET']);
  });

  test('a language picked from the globe before the script is the one the app opens in', async ({ page }) => {
    await own(page);
    const go = await held(page);
    await page.goto('/', { waitUntil: 'commit' });
    await page.fill('#a-identifier', '0501234567');
    await page.selectOption('#lang-btn', 'fr');
    go();
    await ready(page);
    await page.waitForFunction(`S.lang==='fr'&&_langLoaded('fr')`);
    await expect(page.locator('.auth-title')).toHaveText('Se connecter');
    await expect(page.locator('#lang-btn')).toHaveValue('fr');
    expect(await page.evaluate(`localStorage.getItem('cq_lang')`)).toBe('fr');
    await expect(page.locator('#a-identifier')).toHaveValue('0501234567');
  });

  test('Sign in tapped before the script is not lost to the eye, the language or the logo tapped after it', async ({ page }) => {
    await own(page);
    const calls = await captureRpc(page, 'customer_login', [customer]);
    const go = await held(page);
    await page.goto('/', { waitUntil: 'commit' });
    await page.fill('#a-identifier', '0501234567');
    await page.fill('#a-pwd', 'Zq8xTselah');
    await page.locator('.auth-submit').click();
    await page.locator('.pw-eye').click();
    await page.locator('#lang-sw').click();
    await page.locator('.topbar-logo').click();
    await expect(page.locator('.auth-submit')).toBeDisabled(); // still on its way
    go();
    await page.waitForFunction('typeof S!=="undefined"&&!!S.loggedIn', undefined, { timeout: 15000 });
    expect(calls.map((c) => [c.p_identifier, c.p_pwd])).toEqual([['+966501234567', 'Zq8xTselah']]);
    expect(await page.evaluate('S.lang')).toBe('ar'); // and the small taps are carried out too
  });

  test('before the script: the eye alone is kept', async ({ page }) => {
    await own(page);
    const go = await held(page);
    await page.goto('/', { waitUntil: 'commit' });
    await page.fill('#a-pwd', 'Zq8xTselah');
    await page.locator('.pw-eye').click();
    go();
    await ready(page);
    await expect(page.locator('#a-pwd')).toHaveAttribute('type', 'text');
    await expect(page.locator('#a-pwd')).toHaveValue('Zq8xTselah');
  });

  // a page of its own: on a second visit WebKit answers the script from its memory, past the hold
  test('before the script: the eye twice is none, and Create account takes the place of Sign in', async ({ page }) => {
    await own(page);
    const calls = await captureRpc(page, 'customer_login', [customer]);
    const go = await held(page);
    await page.goto('/', { waitUntil: 'commit' });
    await page.fill('#a-identifier', '0501234567');
    await page.fill('#a-pwd', 'Zq8xTselah');
    await page.locator('.pw-eye').click();
    await page.locator('.pw-eye').click();
    await page.locator('.auth-submit').click();
    await page.locator('.auth-switch').click();
    await expect(page.locator('.auth-submit')).toBeEnabled(); // no sign-in is on its way any more
    go();
    await ready(page);
    await expect(page.locator('.auth-title')).toHaveText('Create account');
    await expect(page.locator('#a-pwd')).toHaveAttribute('type', 'text'); // a new password shows as typed (37)
    expect(calls).toHaveLength(0);
  });

  test('no form by itself for a phone that is signed in, kept signed in, on Create account, or on a link that opens something else', async ({ browser }, testInfo) => {
    const u = testInfo.project.use;
    // each in a context of its own: a sign-in or a cookie of one must not answer for the next
    const none = async (path: string, before: (p: Page) => Promise<void>) => {
      const ctx = await browser.newContext({ baseURL: u.baseURL, serviceWorkers: 'block', bypassCSP: true, viewport: u.viewport, userAgent: u.userAgent, isMobile: u.isMobile, hasTouch: u.hasTouch, deviceScaleFactor: u.deviceScaleFactor });
      const p = await ctx.newPage();
      await p.addInitScript(() => { (window as unknown as { __noPre?: boolean }).__noPre = false; });
      await before(p);
      await stubSupabase(p, {});
      const go = await held(p);
      await p.goto(path, { waitUntil: 'commit' });
      await p.waitForFunction('document.readyState!=="loading"||!!document.getElementById("toast-container")');
      expect(await p.locator('#a-identifier').count(), path).toBe(0);
      expect(await p.evaluate('typeof window._pfEnd'), path).toBe('undefined');
      go();
      await waitForSb(p);
      await ctx.close();
    };
    await none('/', async (p) => { await loginCustomer(p, customer); }); // signed in
    await none('/', async (p) => { await p.addInitScript(() => { try { document.cookie = 'mm_in=b; Path=/'; } catch { /* no cookies on the blank page */ } }); }); // kept signed in by our servers
    await none('/signup', async () => {}); // Create account
    await none('/?appfix=abc', async () => {}); // a personal link
    await none('/?auth=forgot', async () => {});
  });

  test('a ride link from the website still gets the form, and Arabic reads right to left from the first paint', async ({ page }) => {
    await lang(page, 'ar');
    await own(page);
    const go = await held(page);
    await page.goto('/?ev=jcc&session=2026-12-31&lang=ar', { waitUntil: 'commit' });
    await expect(page.locator('.auth-title')).toHaveText('تسجيل الدخول');
    await expect(page.locator('[data-idk="m"]')).toHaveText('الجوال');
    await expect(page.locator('[data-idk="e"]')).toHaveText('البريد الإلكتروني');
    await expect(page.locator('#a-id-lbl')).toHaveText('البريد الإلكتروني أو رقم الجوال');
    expect(await page.evaluate('document.documentElement.dir')).toBe('rtl');
    go();
    await ready(page);
    await expect(page.locator('.auth-title')).toHaveText('تسجيل الدخول');
  });

  for (const [l, title, hint] of [['ar', 'تسجيل الدخول', 'رقم الجوال'], ['fr', 'Se connecter', '']]) test(`the words of the language come late (${l}): the form stays in it, and the box being typed in stays the same`, async ({ page }) => {
    await lang(page, l);
    await own(page);
    await captureRpc(page, 'merch_public', { open: true, items: [{ id: 'tee' }] }); // the card under the form
    let words: () => void = () => {};
    const late = new Promise<void>((r) => { words = r; });
    await page.route(new RegExp(`/lang/${l}\\.json`), async (route) => { await late; await route.continue(); });
    const go = await held(page);
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('.auth-title')).toHaveText(title);
    await page.evaluate(`document.getElementById('a-identifier')._own=1`);
    await page.fill('#a-identifier', '0501234567');
    await page.locator('#a-pwd').pressSequentially('Zq8x');
    // every title the form shows from here on, and a card drawn before the language was chosen
    await page.evaluate(`(()=>{window.__seen=[];new MutationObserver(()=>{const t=document.querySelector('.auth-title');if(t&&!__seen.includes(t.textContent))__seen.push(t.textContent);if(document.querySelector('#mch-auth .mch-card')&&S.lang==='en')__seen.push('card too early');}).observe(document.getElementById('auth-modal'),{childList:true,subtree:true,characterData:true});})()`);
    go();
    await ready(page); // the start waits for the words 2.5 seconds, then goes on without them
    await expect(page.locator('#mch-auth .mch-card')).toBeVisible();
    expect(await page.evaluate(`[S.lang,_langLoaded(S.lang),document.getElementById('a-identifier')._own,document.getElementById('a-identifier').value,document.getElementById('a-pwd').value,document.activeElement.id,document.getElementById('a-lcc').options.length>100]`))
      .toEqual([l, false, 1, '0501234567', 'Zq8x', 'a-pwd', true]);
    await expect(page.locator('.auth-title')).toHaveText(title);
    if (hint) await expect(page.locator('#a-identifier')).toHaveAttribute('placeholder', hint);
    words();
    await page.waitForFunction('_langLoaded(S.lang)&&!document.getElementById("a-identifier")._own'); // drawn once more, now by the app, with its own words
    expect(await page.evaluate(`[S.lang,document.getElementById('a-identifier').value,document.getElementById('a-pwd').value,document.activeElement.id,__seen]`))
      .toEqual([l, '0501234567', 'Zq8x', 'a-pwd', [title]]);
  });
});

test.describe('@customer:signin Mobile or Email', () => {
  async function boot(page: Page, fixtures = {}) {
    await stubSupabase(page, fixtures);
    await page.goto('/');
    await waitForSb(page);
    await expect(page.locator('#auth-modal.as-page .auth-title')).toBeVisible();
  }

  test('Mobile first: the number pad and the dial code; one label; the box stays a username box', async ({ page }) => {
    await boot(page);
    await expect(page.locator('#a-id-lbl')).toHaveText('Email or mobile number');
    await expect(page.locator('.auth-idk .toggle-btn')).toHaveText(['Mobile', 'Email']);
    await expect(page.locator('[data-idk="m"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-idk="e"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#a-lcc')).toBeVisible();
    expect(await page.evaluate(`(()=>{const i=document.getElementById('a-identifier');return [i.getAttribute('inputmode'),i.type,i.autocomplete,i.name,i.placeholder,document.querySelectorAll('#auth-form input[autocomplete="username"]').length];})()`))
      .toEqual(['tel', 'text', 'username', 'username', 'Mobile number', 1]); // what goes in the box, as Password's own: it fits beside the dial code at 320 px
    // both sides of the switch are full targets, side by side
    const r = await page.evaluate(`[...document.querySelectorAll('[data-idk]')].map(b=>{const x=b.getBoundingClientRect();return [Math.round(x.top),x.height>=44,b.scrollWidth<=b.clientWidth];})`) as [number, boolean, boolean][];
    expect(r[0][0]).toBe(r[1][0]);
    expect(r.map((x) => [x[1], x[2]])).toEqual([[true, true], [true, true]]);
    // a number typed with its code carries it: no picker
    await page.fill('#a-identifier', '+20 101 234 5678');
    await expect(page.locator('#a-lcc')).toBeHidden();
    await page.fill('#a-identifier', '0101 234 5678');
    await expect(page.locator('#a-lcc')).toBeVisible();
  });

  test('Email: the email keyboard and no dial code; the device opens on the last one used', async ({ page }) => {
    await boot(page);
    await page.locator('[data-idk="e"]').click();
    expect(await page.evaluate(`[document.getElementById('a-identifier').getAttribute('inputmode'),document.getElementById('a-identifier').placeholder,document.activeElement.id,localStorage.getItem('cq_idk')]`))
      .toEqual(['email', 'Email address', 'a-identifier', 'e']);
    await expect(page.locator('#a-lcc')).toBeHidden();
    await expect(page.locator('[data-idk="e"]')).toHaveClass(/active/);
    await page.reload();
    await waitForSb(page);
    await expect(page.locator('[data-idk="e"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#a-identifier')).toHaveAttribute('inputmode', 'email');
    // a number typed on the Email side still signs in: the dial code comes beside it, as before, and the keyboard stays
    // while it is typed (an address may begin with digits); the switch follows once the box is left
    await page.fill('#a-identifier', '0101 234-5678');
    await expect(page.locator('#a-lcc')).toBeVisible();
    await expect(page.locator('#a-identifier')).toHaveAttribute('inputmode', 'email');
    await page.locator('#a-pwd').focus();
    await expect(page.locator('[data-idk="m"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#a-identifier')).toHaveValue('0101 234-5678');
    expect(await page.evaluate(`[document.getElementById('a-identifier').getAttribute('inputmode'),localStorage.getItem('cq_idk')]`)).toEqual(['tel', 'e']); // nobody tapped: the device still opens on Email
    // a tap is kept
    await page.locator('[data-idk="m"]').click();
    expect(await page.evaluate(`[document.getElementById('a-identifier').value,document.activeElement.id,localStorage.getItem('cq_idk')]`)).toEqual(['0101 234-5678', 'a-identifier', 'm']);
  });

  test('a saved email filled into the Mobile box turns the switch to Email; Mobile tapped again empties it', async ({ page }) => {
    await boot(page);
    await page.fill('#a-identifier', 'noura@example.com'); // as a password manager fills it
    await expect(page.locator('[data-idk="e"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#a-identifier')).toHaveAttribute('inputmode', 'email');
    await expect(page.locator('#a-lcc')).toBeHidden();
    expect(await page.evaluate(`localStorage.getItem('cq_idk')`)).toBe(null); // nobody chose: the device still opens on Mobile
    await page.locator('[data-idk="m"]').click();
    await expect(page.locator('#a-identifier')).toHaveValue('');
    await expect(page.locator('[data-idk="m"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#a-lcc')).toBeVisible();
  });

  test('a sign-in by email is what the device opens on next; the switch goes along to Forgot password', async ({ page }) => {
    await boot(page);
    const calls = await captureRpc(page, 'customer_login', [customer]);
    await page.fill('#a-identifier', 'Noura@Example.com');
    await page.fill('#a-pwd', 'Zq8xTselah');
    await page.press('#a-pwd', 'Enter');
    await page.waitForFunction('document.getElementById("auth-modal").style.display==="none"');
    expect(calls.map((c) => c.p_identifier)).toEqual(['noura@example.com']);
    expect(await page.evaluate(`localStorage.getItem('cq_idk')`)).toBe('e');
    await page.evaluate('doLogout(true)');
    await page.evaluate('goLanding()');
    await expect(page.locator('[data-idk="e"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.cu-forgot-link').click();
    await expect(page.locator('.auth-title')).toHaveText('Reset your password');
    await expect(page.locator('.auth-idk .toggle-btn')).toHaveText(['Mobile', 'Email']);
    await page.locator('[data-idk="m"]').click();
    await page.fill('#a-identifier', '0501234567');
    expect(decodeURIComponent((await page.locator('#fg-wa').getAttribute('href'))!)).toContain('\n0501234567');
  });

  test('Arabic: the switch and the label', async ({ page }) => {
    await lang(page, 'ar');
    await boot(page);
    await expect(page.locator('#a-id-lbl')).toHaveText('البريد الإلكتروني أو رقم الجوال');
    await expect(page.locator('.auth-idk .toggle-btn')).toHaveText(['الجوال', 'البريد الإلكتروني']);
    await expect(page.locator('#a-identifier')).toHaveAttribute('placeholder', 'رقم الجوال');
    // the first of the two is at the start of the line: on the right
    const x = await page.evaluate(`[...document.querySelectorAll('[data-idk]')].map(b=>b.getBoundingClientRect().left)`) as number[];
    expect(x[0]).toBeGreaterThan(x[1]);
  });
});

test.describe('@customer:signin Forgot password says when staff answer', () => {
  const hours = (v: unknown) => ({ site_content: [{ key: 'site.contact.supportHours', value: v }] });
  async function forgot(page: Page, fixtures: Record<string, unknown>, now: string, l = 'en') {
    await lang(page, l);
    await page.clock.setFixedTime(new Date(now));
    await stubSupabase(page, fixtures);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate('switchAuthMode("forgot")');
    await expect(page.locator('#fg-wa')).toBeVisible();
  }

  test('no hours set: the sentence is the one of before, and nothing is added', async ({ page }) => {
    await forgot(page, {}, '2026-12-30T10:30:00Z');
    await page.waitForFunction('typeof _fgHrsOf==="function"').catch(() => {});
    await expect(page.locator('#fg-sub')).toHaveText(SUB);
    expect(await page.evaluate('S._fgH')).toBeFalsy();
  });

  test('inside the hours the sentence names them; outside, the next time an answer comes', async ({ page }) => {
    await forgot(page, hours({ en: '16:00-23:00', ar: '16:00-23:00' }), '2026-12-30T15:30:00Z'); // 18:30 in Jeddah
    await expect(page.locator('#fg-sub')).toHaveText(SUB + ' We answer every day from 4 PM to 11 PM.');
    await page.clock.setFixedTime(new Date('2026-12-30T10:30:00Z')); // 13:30: before
    await page.evaluate('switchAuthMode("login");switchAuthMode("forgot")');
    await expect(page.locator('#fg-sub')).toHaveText(SUB + ' We answer every day from 4 PM to 11 PM. The next answer comes today from 4 PM.');
    await page.clock.setFixedTime(new Date('2026-12-30T20:00:00Z')); // 23:00: closed
    await page.evaluate('switchAuthMode("login");switchAuthMode("forgot")');
    await expect(page.locator('#fg-sub')).toHaveText(SUB + ' We answer every day from 4 PM to 11 PM. The next answer comes tomorrow from 4 PM.');
    // the device keeps the hours with the other public settings, for the next open
    expect(await page.evaluate(`JSON.parse(localStorage.getItem('cq_biz_pub')).h`)).toEqual({ en: '16:00-23:00', ar: '16:00-23:00' });
  });

  test('the page opens with its whole sentence: what writes the hours is fetched while the sign-in form stands, and only when hours are set', async ({ browser }, testInfo) => {
    const u = testInfo.project.use;
    for (const set of [true, false]) {
      const ctx = await browser.newContext({ baseURL: u.baseURL, serviceWorkers: 'block', bypassCSP: true, viewport: u.viewport, userAgent: u.userAgent, isMobile: u.isMobile, hasTouch: u.hasTouch, deviceScaleFactor: u.deviceScaleFactor });
      const p = await ctx.newPage();
      await p.addInitScript(() => { (window as unknown as { __riderPartsNow?: boolean }).__riderPartsNow = false; }); // the parts come when asked for, as on a phone
      await lang(p, 'en');
      await stubSupabase(p, set ? hours({ en: '16:00-23:00' }) : {});
      const asked: string[] = [];
      p.on('request', (r) => { if (/rider-parts\/signin/.test(r.url())) asked.push(r.url()); });
      await p.goto('/');
      await waitForSb(p);
      await expect(p.locator('#a-identifier')).toBeVisible();
      if (set) {
        await p.waitForFunction(`S._fgH&&typeof _fgHrsText==='function'&&_fgHrsText('16:00-23:00')!==''`);
        // drawn and read in one go, before anything else could move it
        const [now, y0] = await p.evaluate(`(async()=>{switchAuthMode('forgot');await new Promise(r=>requestAnimationFrame(r));return [document.getElementById('fg-sub').textContent,document.getElementById('fg-wa').getBoundingClientRect().top];})()`) as [string, number];
        expect(now).toContain('We answer every day from');
        await p.evaluate('_signinPart(()=>_fgHrsPaint())'); // written again, as when the part comes late: nothing moves
        expect(await p.evaluate(`document.getElementById('fg-wa').getBoundingClientRect().top`)).toBe(y0);
      } else {
        await p.waitForFunction(`localStorage.getItem('cq_biz_pub')!==null`); // the settings have been read
        expect(asked).toEqual([]);
      }
      await ctx.close();
    }
  });

  test('Arabic: the hours as the app writes them', async ({ page }) => {
    await forgot(page, hours({ en: '16:30-23:00', ar: '16:30-23:00' }), '2026-12-30T10:30:00Z', 'ar');
    await expect(page.locator('#fg-sub')).toContainText('نردّ على الرسائل يوميًا من 4:30 م إلى 11 م. يصل الرد التالي اليوم ابتداءً من 4:30 م.');
  });

  test('hours that run past midnight, a plain string, and what is not two times', async ({ page }) => {
    await forgot(page, hours('18-1'), '2026-12-30T21:30:00Z'); // 00:30 in Jeddah: still inside
    await expect(page.locator('#fg-sub')).toHaveText(SUB + ' We answer every day from 6 PM to 1 AM.');
    // a time never breaks over two lines: the space inside it is a no-break one
    const at = async (v: unknown, iso: string) => (await page.evaluate(([x, t]) => (window as unknown as { _fgHrsText: (a: unknown, b: number) => string })._fgHrsText(x, t as number), [v, Date.parse(iso)] as [unknown, number])).replace(/\u00a0/g, ' ');
    expect(await page.evaluate(`_fgHrsText('16:00-23:00',Date.parse('2026-12-30T15:30:00Z'))`)).toBe('We answer every day from 4\u00a0PM to 11\u00a0PM.');
    expect(await at('18-1', '2026-12-30T23:00:00Z')).toBe('We answer every day from 6 PM to 1 AM. The next answer comes today from 6 PM.'); // 02:00
    expect(await at('09:00 – 24:00', '2026-12-30T20:59:00Z')).toBe('We answer every day from 9 AM to 12 AM.'); // 23:59
    expect(await at({ en: '', ar: '١٦:٠٠-٢٣:٠٠' }, '2026-12-30T15:30:00Z')).toBe('We answer every day from 4 PM to 11 PM.');
    for (const bad of ['', '   ', 'every day', '16:00', '25:00-26:00', '16:00-16:00', '16:75-23:00', null, 7, { en: 'soon' }]) expect(await at(bad, '2026-12-30T15:30:00Z'), String(bad)).toBe('');
  });

  test('hours that arrive after the page is open are written into the sentence that is there', async ({ page }) => {
    await lang(page, 'en');
    await page.clock.setFixedTime(new Date('2026-12-30T15:30:00Z'));
    await stubSupabase(page, {});
    let n = 0;
    await page.route(/\/rest\/v1\/site_content\?.*biz\.public/, async (route) => {
      n++;
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(n > 1 ? [{ key: 'site.contact.supportHours', value: { en: '16:00-23:00' } }] : []) });
    });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate('switchAuthMode("forgot")');
    await page.fill('#a-identifier', '0501234567');
    await expect(page.locator('#fg-sub')).toHaveText(SUB);
    await page.evaluate('_bizPubBoot()');
    await expect(page.locator('#fg-sub')).toHaveText(SUB + ' We answer every day from 4 PM to 11 PM.');
    await expect(page.locator('#a-identifier')).toHaveValue('0501234567'); // nothing typed is lost
  });
});
