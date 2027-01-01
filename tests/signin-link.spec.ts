import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// A forgotten password answered with a one-use sign-in link on WhatsApp or a QR code at the desk (2026-12-27; rider part
// 'signin', staff part 'forgotpw', migration 20261227150000, whose rules have their own proof on a database). The stub keeps
// one link as the database does: looking uses nothing, the first opening does, the same page may ask again. Invented names.

const J = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
const CODE = 'c0de'.repeat(12), RIDER = { id: 'l1', name: 'Sample Rider', email: 'sample@example.com', phone: '+966500000001' };
type Db = { state: 'live' | 'gone' | 'late'; said: string | null; down: number; lose: number; used: string | null; must: boolean; tok: string; log: { fn: string; body: Record<string, string>; ref: string }[] };
async function boot(page: Page, over: Partial<Db> = {}, o: { lang?: string; path?: string; who?: Record<string, unknown> | null; keep?: boolean } = {}) {
  const db: Db = { state: 'live', said: '+966500000001', down: 0, lose: 0, used: null, must: false, tok: 'a1'.repeat(24), log: [], ...over };
  await stubSupabase(page, { sessions: [], bikes: [], 'rpc:customer_token_ok': true });
  await page.route(/\/rest\/v1\/rpc\/(customer_signin_link|customer_signin_link_open|customer_profile|customer_pwd_state|customer_set_own_password)(\?|$)/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...J, 'access-control-allow-headers': '*' } });
    const fn = r.request().url().split('/rpc/')[1].split('?')[0], body = r.request().postDataJSON() || {};
    db.log.push({ fn, body, ref: r.request().headers().referer || '' });
    const say = (v: unknown) => r.fulfill({ status: 200, headers: J, body: JSON.stringify(v) });
    if (fn.startsWith('customer_signin_link') && db.down > 0) { db.down--; return r.abort(); }
    if (fn === 'customer_signin_link') {
      if (body.p_code !== CODE) return say({ ok: false, error: 'gone' });
      if (db.used || db.state !== 'live') return say({ ok: false, error: db.state === 'late' ? 'late' : 'gone', said: db.said });
      return say({ ok: true, said: db.said, same: body.p_id === RIDER.id });
    }
    if (fn === 'customer_signin_link_open') {
      if (body.p_code !== CODE || db.state !== 'live' || (db.used && db.used !== body.p_try)) return say([]);
      db.used = body.p_try; db.must = true;
      if (db.lose > 0) { db.lose--; return r.abort(); } // it was used, and the answer never arrived
      return say([{ id: RIDER.id, name: RIDER.name, session_token: db.tok }]);
    }
    if (fn === 'customer_profile') return say(body.p_id === RIDER.id ? [RIDER] : []);
    if (fn === 'customer_pwd_state') return say(body.p_id === RIDER.id && db.must);
    db.must = false; db.tok = 'b2'.repeat(24); return say(db.tok);
  });
  const kept: Record<string, string>[] = [];
  await page.route('**/api/keep', (r) => { kept.push(r.request().postDataJSON()); return r.fulfill({ status: 200, headers: J, body: '{"ok":true}' }); });
  if (o.keep) await page.addInitScript(() => { (window as unknown as { __keep: boolean }).__keep = true; });
  await page.addInitScript((l) => localStorage.setItem('cq_lang', l), o.lang || 'en');
  if (o.who) await page.addInitScript((c) => { if (!sessionStorage.getItem('spec_once')) { sessionStorage.setItem('spec_once', '1'); localStorage.setItem('cq_session', c); } }, JSON.stringify(o.who));
  await page.goto(o.path ?? '/reset#' + CODE);
  await waitForSb(page);
  return { db, kept };
}
const opened = (db: Db) => db.log.filter((x) => x.fn === 'customer_signin_link_open');
const box = (page: Page) => page.locator('#pwd-gate .sl-box');
const plain = async (page: Page, sel: string) => ((await page.locator(sel).textContent()) || '').replace(/[\u2066-\u2069]/g, '');

test.describe('@customer:auth a one-use sign-in link', () => {
  test('opening it uses nothing; one tap signs in, and a password of their own is asked for', async ({ page }) => {
    const { db, kept } = await boot(page, {}, { keep: true });
    await expect(box(page).locator('.pg-title')).toHaveText('Sign in');
    await expect(box(page)).toContainText('0500000001');
    await expect(box(page)).toContainText('You choose a new password next.');
    // a chat app that opens the link to draw its preview gets no further than this
    expect(opened(db).length).toBe(0);
    expect(db.used).toBeNull();
    // the code has left the address, the tab's history and every referrer
    expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe('/');
    expect(db.log.every((x) => !x.ref.includes(CODE))).toBe(true);
    await box(page).locator('#sl-go').dblclick();
    await expect(page.locator('#pwd-gate #pm-new')).toBeVisible();
    expect(opened(db).length).toBe(1); // the second tap asked nothing
    expect(opened(db)[0].body.p_try).toMatch(/^[0-9a-f]{32}$/);
    expect(await page.evaluate(`S.loggedIn.id+'|'+JSON.parse(localStorage.getItem('cq_session')).session_token`)).toBe('l1|' + db.tok);
    await expect(page.locator('#auth-modal')).toBeHidden(); // the sign-in form under it is gone
    expect(await page.evaluate(`JSON.stringify([window.mmSl||'',sessionStorage.getItem('mm_sl'),sessionStorage.getItem('mm_sl_t')])`)).toBe('["",null,null]');
    await expect.poll(() => kept.find((k) => k.do === 'save')?.id).toBe('l1'); // this site's server keeps the sign-in
    await page.locator('#pm-new').fill('Corniche442');
    await page.locator('#pm-save').click();
    await expect(page.locator('#pwd-gate')).toHaveCount(0);
    expect(await page.evaluate(`S.loggedIn.session_token`)).toBe('b2'.repeat(24));
    expect(await page.evaluate(`[...Array(localStorage.length)].map((_,i)=>localStorage.getItem(localStorage.key(i))).join('|').includes('${CODE}')`)).toBe(false);
  });

  for (const state of ['gone', 'late'] as const) test(`a ${state} link opens Sign in with what the rider typed filled in`, async ({ page }) => {
    const { db } = await boot(page, { state });
    await expect(page.locator('#auth-err')).toHaveText('This link no longer works. It was already used, or its time is up.');
    await expect(page.locator('#a-identifier')).toHaveValue('0500000001');
    await expect(page.locator('#pwd-gate')).toHaveCount(0);
    expect(opened(db).length).toBe(0);
    await page.locator('.cu-forgot-link').click(); // and on to a new one, the number still there
    await expect(page.locator('#a-identifier')).toHaveValue('0500000001');
    expect(decodeURIComponent((await page.locator('#fg-wa').getAttribute('href'))!)).toMatch(/send me a link to sign in\.\n0500000001$/);
  });

  test('used on another phone between the page and the tap: Sign in, and nobody is let in', async ({ page }) => {
    const { db } = await boot(page);
    await expect(box(page)).toBeVisible();
    db.used = 'somebody else';
    await box(page).locator('#sl-go').click();
    await expect(page.locator('#auth-err')).toContainText('no longer works');
    expect(await page.evaluate('!!(S.loggedIn||getSession())')).toBe(false);
  });

  test('a link cut short on the way, and a made-up code, say the same and name nobody', async ({ page }) => {
    const { db } = await boot(page, {}, { path: '/reset#c0dec0de' });
    await expect(page.locator('#auth-err')).toContainText('no longer works');
    await expect(page.locator('#a-identifier')).toHaveValue('');
    expect(db.log.filter((x) => x.fn.startsWith('customer_signin')).length).toBe(0);
    await page.goto('about:blank');
    await page.goto('/reset#' + '0'.repeat(48));
    await expect(page.locator('#auth-err')).toContainText('no longer works');
    await expect(page.locator('#a-identifier')).toHaveValue('');
  });

  test('an answer lost on the way: the same page asks again and gets in', async ({ page }) => {
    const { db } = await boot(page, { lose: 1 });
    await box(page).locator('#sl-go').click();
    await expect(page.locator('#pm-new')).toBeVisible();
    const tries = opened(db);
    expect(tries.length).toBe(2);
    expect(tries[0].body.p_try).toBe(tries[1].body.p_try);
  });

  test('the answer lost twice and the page loaded again: the same tab still gets in, and it counts as a sign-in by link', async ({ page }) => {
    const { db } = await boot(page, { lose: 2 });
    await box(page).locator('#sl-go').click();
    await expect(box(page).locator('#sl-err')).toHaveText('No connection. Check your internet and try again.');
    expect(db.used).not.toBeNull(); // the database let it in; the page never heard
    await page.reload();
    await expect(box(page).locator('#sl-go')).toHaveText('Sign in');
    await page.evaluate(`(()=>{const f=_fnl;window.__in=[];window._fnl=function(e,d){if(e==='v_in')window.__in.push(d);return f(e,d);};})()`);
    await box(page).locator('#sl-go').click();
    await expect(page.locator('#pm-new')).toBeVisible();
    expect(new Set(opened(db).map((x) => x.body.p_try)).size).toBe(1);
    expect(await page.evaluate(`window.__in.join()`)).toBe('link');
  });

  test('opened on the old address: the link comes through behind that page’s hand-over, and what it brings is kept', async ({ page }) => {
    await page.addInitScript(() => { if (!sessionStorage.getItem('spec_n')) { sessionStorage.setItem('spec_n', '1'); localStorage.setItem('cq_move_n', 'ab'.repeat(12)); } });
    const load = Buffer.from(JSON.stringify({ 'l:cq_spec_moved': 'yes' })).toString('base64url');
    await boot(page, {}, { path: `/reset?mm-n=${'ab'.repeat(12)}#mm-move=${load}&mm-hash=${CODE}` });
    await expect(box(page).locator('.pg-title')).toHaveText('Sign in');
    expect(page.url()).not.toMatch(/mm-|c0de|reset/);
    expect(await page.evaluate(`localStorage.getItem('cq_spec_moved')`)).toBe('yes');
  });

  test('no signal: said on the page, the button works again, and a reload brings the page back', async ({ page }) => {
    const { db } = await boot(page, { down: 2 }); // the first look fails, and its second try
    await expect(box(page).locator('#sl-err')).toHaveText('No connection. Check your internet and try again.');
    await expect(box(page).locator('#sl-go')).toHaveText('Try again');
    await box(page).locator('#sl-go').click();
    await expect(box(page).locator('#sl-go')).toHaveText('Sign in');
    db.down = 2;
    await box(page).locator('#sl-go').click();
    await expect(box(page).locator('#sl-err')).toHaveText('No connection. Check your internet and try again.');
    await expect(box(page).locator('#sl-go')).toBeEnabled();
    await page.reload();
    await expect(box(page).locator('#sl-go')).toHaveText('Sign in');
    await box(page).locator('#sl-go').click();
    await expect(page.locator('#pm-new')).toBeVisible();
  });

  test('another account on this phone is asked about first, and only the number that was typed is named', async ({ page }) => {
    const who = { id: 'o1', name: 'Other Person', email: 'other@example.com', phone: '+966500000002', session_token: 'tok-other' };
    const { db } = await boot(page, {}, { who });
    await expect(box(page).locator('.pg-title')).toHaveText('Switch account?');
    await expect(box(page).locator('.pg-sub')).toHaveText('You are signed in as Other Person. Sign in as 0500000001 instead?');
    await expect(box(page)).not.toContainText('Sample');
    await box(page).locator('#sl-no').click(); // Cancel: they stay, and the link stays good
    await expect(page.locator('#pwd-gate')).toHaveCount(0);
    expect(await page.evaluate('S.loggedIn.id')).toBe('o1');
    expect(opened(db).length).toBe(0);
    await page.goto('about:blank');
    await page.goto('/reset#' + CODE);
    await page.evaluate(`(()=>{const f=doLogout;window.doLogout=function(s){window.__out=(S.loggedIn||{}).id+'|'+!!s;return f(s);};})()`);
    await box(page).locator('#sl-go').click();
    await expect(page.locator('#pm-new')).toBeVisible();
    expect(await page.evaluate(`window.__out+'|'+S.loggedIn.id`)).toBe('o1|true|l1');
  });

  test('nothing typed: the question says only that it is another account; the same account just signs in', async ({ page }) => {
    const who = { id: 'o1', name: 'Other Person', email: 'other@example.com', phone: '+966500000002', session_token: 'tok-other' };
    await boot(page, { said: null }, { who });
    await expect(box(page).locator('.pg-sub')).toHaveText('You are signed in as Other Person. This link is for another account. Sign in to that one instead?');
    await page.evaluate(`localStorage.setItem('cq_session',JSON.stringify({id:'l1',name:'Sample Rider',session_token:'${'a1'.repeat(24)}'}))`);
    await page.goto('about:blank');
    await page.goto('/reset#' + CODE);
    await expect(box(page).locator('.pg-title')).toHaveText('Sign in');
  });

  test('a dead link leaves whoever is signed in here signed in', async ({ page }) => {
    const who = { id: 'o1', name: 'Other Person', email: 'other@example.com', phone: '+966500000002', session_token: 'tok-other' };
    await boot(page, { state: 'gone' }, { who });
    await expect(page.locator('#toast-container .toast')).toContainText('no longer works');
    await expect(page.locator('#pwd-gate')).toHaveCount(0);
    expect(await page.evaluate('S.loggedIn.id')).toBe('o1');
  });

  test('a password typed under it that answers late never lands over the link’s sign-in', async ({ page }) => {
    await boot(page);
    await expect(box(page)).toBeVisible();
    await page.evaluate(`S._lwSeq=7;S._authBusy=7`);
    await box(page).locator('#sl-go').click();
    await expect(page.locator('#pm-new')).toBeVisible();
    expect(await page.evaluate(`S._lwSeq>7&&S._authBusy===false`)).toBe(true);
  });

  for (const said of ['+966500000001', null]) test(`Arabic: the question about another account speaks to women and men alike (${said ? 'number' : 'no number'})`, async ({ page }) => {
    await boot(page, { said }, { lang: 'ar', who: { id: 'o1', name: 'Other Person', email: 'other@example.com', phone: '+966500000002', session_token: 'tok-other' } });
    await expect(box(page).locator('.pg-sub')).toContainText('الحساب المفتوح هنا باسم Other Person');
    await expect(box(page).locator('.pg-sub')).not.toContainText(/أنت مسجّل|هل تريد/);
  });

  test('Arabic: right to left, the number left to right', async ({ page }) => {
    await boot(page, {}, { lang: 'ar' });
    await expect(box(page).locator('.pg-title')).toHaveText('تسجيل الدخول');
    await expect(box(page).locator('bdi')).toHaveAttribute('dir', 'ltr');
    expect(await page.evaluate(`getComputedStyle(document.querySelector('.sl-box')).direction`)).toBe('rtl');
  });
});

test.describe('@customer:auth the Forgot password page', () => {
  test('the first message carries what was typed on Sign in or here, and the ride they wanted waits for the link', async ({ page }) => {
    const { db } = await boot(page, {}, { path: '/' });
    await page.fill('#a-identifier', '01012345678');
    await page.locator('#a-lcc').evaluate((e: HTMLSelectElement) => { e.value = '+20'; });
    await page.locator('.cu-forgot-link').click();
    const msg = async () => decodeURIComponent((await page.locator('#fg-wa').getAttribute('href'))!.split('?text=')[1]);
    await expect(page.locator('#a-identifier')).toHaveValue('01012345678');
    expect(await msg()).toBe('Hi MicroMobility, I forgot my password. Please send me a link to sign in.\n+20 01012345678');
    await page.fill('#a-identifier', '');
    expect(await msg()).toBe('Hi MicroMobility, I forgot my password. Please send me a link to sign in.');
    await page.fill('#a-identifier', 'sample@example.com');
    expect(await msg()).toMatch(/\nsample@example\.com$/);
    await page.evaluate(`sessionStorage.setItem('cq_open_event',JSON.stringify({ev:'jcc',id:'2099-01-02'}));document.getElementById('fg-wa').addEventListener('click',e=>e.preventDefault())`);
    await page.locator('#fg-wa').click();
    await page.getByRole('button', { name: 'Back to sign in' }).click();
    await expect(page.locator('#a-identifier')).toHaveValue('sample@example.com');
    // the link opens in a new tab of the same browser
    await page.evaluate(`sessionStorage.clear()`);
    await page.goto('about:blank');
    await page.goto('/reset#' + CODE);
    await page.evaluate(`window.__put=[];{const f=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===_EVLINK_KEY)window.__put.push(v);return f.call(this,k,v);};}`);
    await box(page).locator('#sl-go').click();
    await expect(page.locator('#pm-new')).toBeVisible();
    expect(db.used).not.toBeNull();
    expect(await page.evaluate(`window.__put.join()`)).toContain('2099-01-02'); // the ride is handed on to this tab
    expect(await page.evaluate(`localStorage.getItem('mm_fg')`)).toBeNull();
  });
});

const CUSTS = [{ id: 'c77', name: 'Huda Saleh', phone: '+966551234567', email: 'huda@example.com' }, { id: 'c78', name: 'Noor Omar', phone: '', email: 'noor@example.com' }];
async function desk(page: Page, answer: (b: Record<string, string>) => unknown, typed: string) {
  const calls: Record<string, string>[] = [];
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: CUSTS, site_content: [] });
  await page.route(/\/rest\/v1\/rpc\/staff_signin_link\b/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...J, 'access-control-allow-headers': '*' } });
    const b = r.request().postDataJSON(); calls.push(b);
    const v = answer(b) as { code?: string; status?: number };
    return r.fulfill({ status: v.status || 200, headers: J, body: JSON.stringify(v) });
  });
  await unlockStaff(page);
  await page.goto('/forgot-password');
  await waitForSb(page);
  await page.waitForFunction(`S.view==='staff'&&S.staffTab==='forgotpw'&&(S.customers||[]).length>=2`);
  await page.locator('#fpw-q').fill(typed);
  await page.locator('#tab-forgotpw .fpw-row .fpw-go').click();
  return calls;
}
const dlg = (page: Page) => page.locator('#confirm-modal .fpw-dlg');

test.describe('@staff:forgotpw a link or a QR code', () => {
  test('the link: one call with what was typed, a WhatsApp message in the account’s language, no email, no code in the log', async ({ page }) => {
    const calls = await desk(page, (b) => ({ ok: true, code: CODE, kind: b.p_kind, ends_at: '2026-12-27T21:00:00Z', lang: 'ur' }), '0551234567');
    await expect(dlg(page)).toContainText('New password for Huda Saleh?');
    expect(await plain(page, '#confirm-modal .chrome-dbody')).toBe('Send it only to the number on the account: 0551234567');
    await expect(dlg(page).locator('.fpw-acts button')).toHaveText(['Send a link on WhatsApp', 'Show a QR code', 'Send a password']);
    expect(calls.length).toBe(0);
    await dlg(page).getByRole('button', { name: 'Send a link on WhatsApp' }).dblclick();
    await expect(page.locator('#confirm-modal .ca-msg-box')).toBeVisible();
    expect(calls).toEqual([{ p_customer: 'c77', p_kind: 'link', p_said: '0551234567' }]);
    await expect(page.locator('#ca-msg-lang')).toHaveValue('ur');
    await expect(page.locator('#confirm-modal .ca-mail, #confirm-modal .ca-pwd')).toHaveCount(0);
    for (const l of ['ur', 'en', 'ar', 'fr', 'es', 'pt', 'hi', 'tl', 'ne', 'bn', 'ms']) {
      await page.locator('#ca-msg-lang').selectOption(l);
      const txt = await page.locator('#ca-msg-text').inputValue();
      expect(txt, l).toMatch(new RegExp(`\\nhttps://experiences\\.micromobility\\.sa/reset#${CODE}\\n`));
      expect(txt.match(/https?:/g)!.length, l).toBe(1);
      expect(txt, l).toContain('12');
      expect(txt, l).not.toContain('huda@');
    }
    const wa = page.locator('#confirm-modal a.ca-wa');
    expect(await wa.getAttribute('href')).toContain('https://wa.me/966551234567?text=');
    await wa.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault()));
    await wa.click();
    expect(await page.evaluate(`JSON.stringify([S.fullLog||[],localStorage.getItem('cq_full_log'),localStorage.getItem('cq_errors')]).includes('${CODE}')`)).toBe(false);
  });

  test('the QR code: the same address on the desk’s screen, taken off after ten minutes, with a new one a tap away', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-27T17:35:00Z') });
    const calls = await desk(page, (b) => ({ ok: true, code: CODE, kind: b.p_kind, ends_at: '2026-12-27T17:45:00Z', lang: null }), 'huda');
    await dlg(page).getByRole('button', { name: 'Show a QR code' }).click();
    await expect(dlg(page).locator('.fpw-qr svg')).toBeVisible();
    expect(await plain(page, '#confirm-modal .fpw-qrs')).toBe('The rider scans it with their own phone. It works once, until 8:45 PM.');
    expect(await page.evaluate(`document.querySelector('.fpw-qr').innerHTML===(()=>{const d=document.createElement('div');d.innerHTML=QR.svg('https://experiences.micromobility.sa/reset#${CODE}',{size:260,margin:4,logo:false,pad:6,label:'Sign-in code for Huda Saleh'});return d.innerHTML;})()`)).toBe(true);
    expect(await dlg(page).innerHTML()).not.toContain(CODE);
    // tapped, it fills the screen, its code still not in the page's words; it goes with the code when that runs out
    await dlg(page).locator('.fpw-qr').click();
    await expect(page.locator('#qr-full .cu-qr-box svg')).toBeVisible();
    expect(await page.locator('#qr-full').innerHTML()).not.toContain(CODE);
    await page.clock.fastForward(601000);
    await page.clock.runFor(2000);
    await expect(page.locator('#qr-full')).toHaveCount(0);
    await expect(dlg(page).locator('.fpw-qr')).toHaveCount(0);
    await expect(dlg(page)).toContainText('This code has run out.');
    await dlg(page).getByRole('button', { name: 'New code' }).click();
    await expect(dlg(page).locator('.fpw-qr svg')).toBeVisible();
    expect(calls.map((c) => c.p_kind)).toEqual(['qr', 'qr']);
  });

  test('an account without a number has no link to send; a refusal is said and shows nothing', async ({ page }) => {
    let v: unknown = { ok: false, error: 'gone' };
    await desk(page, () => v, 'noor');
    await expect(dlg(page)).toContainText('This account has no phone number.');
    await expect(dlg(page).locator('.fpw-acts button')).toHaveText(['Show a QR code', 'Send a password']);
    for (const [a, say] of [[{ ok: false, error: 'gone' }, 'No account found'], [{ status: 403, code: '42501', message: 'ROLE_REFUSED' }, 'Your role cannot do this']] as const) {
      v = a;
      if (!(await dlg(page).isVisible())) await page.locator('#tab-forgotpw .fpw-row .fpw-go').click();
      await dlg(page).getByRole('button', { name: 'Show a QR code' }).click();
      await expect(page.locator('#toast-container')).toContainText(say);
      await expect(page.locator('#confirm-modal svg')).toHaveCount(0);
    }
  });

  test('the account editor has it too, for the roles that set a password and never the first-names-only desk', async ({ page }) => {
    await desk(page, () => ({ ok: true, code: CODE, ends_at: '2026-12-27T17:45:00Z' }), 'huda');
    await page.evaluate('closeConfirm();showEditCustomerModal("c77")');
    await page.locator('.cf-lnk').click();
    await expect(dlg(page)).toContainText('New password for Huda Saleh?');
    await page.evaluate('closeConfirm();S._piiMin=true;showEditCustomerModal("c77")');
    await expect(page.locator('.cf-lnk')).toHaveCount(0);
  });
});
