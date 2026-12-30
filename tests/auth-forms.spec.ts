import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, waitForSb } from './helpers/supabase';

// Sign in and Create account as real forms (UX round 2026-12-08): the browser's submit, the keyboard's
// Next chain, a dial-code picker on sign-in, country names in the dial-code list, every sign-up mistake
// shown at once beside its box, digits of four scripts, a native Remember me, 44 px targets.

const customer = { id: 'c9', name: 'Test User', email: 'x@y.com', phone: '+201012345678', height: 170, type_preference: 'Any', created_at: '2026-01-01', session_token: 'tok9' };

async function boot(page: Page, fixtures = {}) {
  await stubSupabase(page, fixtures);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('openAuthModal()');
}
async function captureRpc(page: Page, fn: string, result: unknown) {
  const calls: Record<string, unknown>[] = [];
  await page.route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), async (route) => {
    calls.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(result) });
  });
  return calls;
}

test('sign-in is a form a password manager can read', async ({ page }) => {
  await boot(page);
  const a = await page.evaluate(`(()=>{const f=document.getElementById('auth-form'),i=document.getElementById('a-identifier'),p=document.getElementById('a-pwd'),b=f.querySelector('.auth-submit');
    return {tag:f.tagName,nov:f.noValidate,iform:i.form===f,auto:i.autocomplete,mode:i.inputMode,type:i.type,req:i.required,areq:i.getAttribute('aria-required'),hint:i.getAttribute('enterkeyhint'),
      pauto:p.autocomplete,phint:p.getAttribute('enterkeyhint'),preq:p.required,btn:b.type,others:[...f.querySelectorAll('button')].filter(x=>x!==b).every(x=>x.type==='button')};})()`);
  // mode: Mobile comes first since 30 December 2026 (the number pad); it is still one text box named username
  expect(a).toEqual({ tag: 'FORM', nov: true, iform: true, auto: 'username', mode: 'tel', type: 'text', req: true, areq: 'true', hint: 'next',
    pauto: 'current-password', phint: 'go', preq: true, btn: 'submit', others: true });
});

test('sign-in: the dial-code picker shows for a number without its code and sends that country', async ({ page }) => {
  await boot(page);
  const calls = await captureRpc(page, 'customer_login', [customer]);
  await expect(page.locator('#a-lcc')).toBeVisible();          // Mobile comes first (30 December 2026): the dial code is beside the box
  await page.locator('[data-idk="e"]').click();                // Email: the box as it was before the switch
  await expect(page.locator('#a-lcc')).toBeHidden();
  await page.fill('#a-identifier', 'someone@example.com');
  await expect(page.locator('#a-lcc')).toBeHidden();           // an email never shows it
  await page.fill('#a-identifier', '+20 101 234 5678');
  await expect(page.locator('#a-lcc')).toBeHidden();           // nor a number that carries its code
  await page.fill('#a-identifier', '0101 234-5678');
  await expect(page.locator('#a-lcc')).toBeVisible();
  await page.selectOption('#a-lcc', '+20');
  await page.fill('#a-pwd', 'Zq8xTselah');
  await page.press('#a-pwd', 'Enter');
  await page.waitForFunction('document.getElementById("auth-modal").style.display==="none"');
  expect(calls.length).toBe(1);
  expect(calls[0].p_identifier).toBe('+201012345678');
});

test('sign-in by email still sends the email, and by a Saudi number +966', async ({ page }) => {
  await boot(page);
  const calls = await captureRpc(page, 'customer_login', []);
  await page.fill('#a-identifier', ' Someone@Example.com ');
  await page.fill('#a-pwd', 'Zq8xTselah');
  await page.locator('.auth-submit').click();
  await expect(page.locator('#auth-err')).not.toBeEmpty();
  await page.fill('#a-identifier', '٠٥٠ ٨٧٢ ٧٠١٢');
  await page.locator('.auth-submit').click();
  await expect.poll(() => calls.length).toBe(2);
  expect(calls.map(c => c.p_identifier)).toEqual(['someone@example.com', '+966508727012']);
});

test('sign-in: Enter in the first box moves to the password; empty boxes are marked', async ({ page }) => {
  await boot(page);
  await page.fill('#a-identifier', 'x@y.com');
  await page.press('#a-identifier', 'Enter');
  expect(await page.evaluate('document.activeElement.id')).toBe('a-pwd');
  await expect(page.locator('#auth-err')).toBeEmpty();           // nothing was sent
  await page.press('#a-pwd', 'Enter');
  await expect(page.locator('#a-pwd')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#a-pwd-err')).toBeVisible();
});

test('the dial-code list names its countries: Saudi Arabia first and again in place, never Israel', async ({ page }) => {
  await boot(page);
  await page.evaluate('switchAuthMode("signup");_suShow(2)'); // the number is on the second screen
  const closed = await page.evaluate(`[...document.getElementById('a-cc').options].slice(0,2).map(o=>o.textContent)`) as string[];
  expect(closed[0]).toBe('+966');                                // closed: the code alone fits the box
  await page.focus('#a-cc');
  const open = await page.evaluate(`[...document.getElementById('a-cc').options].map(o=>o.textContent)`) as string[];
  expect(open[0]).toBe('Saudi Arabia +966');
  expect(open.filter(x => x === 'Saudi Arabia +966').length).toBe(2);
  expect(open).toContain('Egypt +20');
  expect(open).toContain('United States / Canada +1');
  const rest = open.slice(1).map(x => x.replace(/ \+\d+$/, ''));
  expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b, 'en')));
  await page.selectOption('#a-cc', '+20');
  await page.focus('#a-phone');
  expect(await page.evaluate(`(()=>{const s=document.getElementById('a-cc');return s.options[s.selectedIndex].textContent+'|'+s.value;})()`)).toBe('+20|+20');
  // every language: a name for every code, Saudi Arabia on top, and the word Israel nowhere
  const langs = await page.evaluate(`(()=>{const was=S.lang,out={};for(const l of ['en','ar','bn','es','fr','hi','ms','ne','pt','tl','ur']){S.lang=l;const r=_ccNamedRows();
    out[l]={n:r.length,top:r[0][0],blank:r.filter(x=>!x[1]).length,bad:r.filter(x=>/isra|إسرائيل|اسرائيل|इज़राइल|इजरायल|ইসরায়েল|اسرائیل/i.test(x[1])).length};}S.lang=was;return out;})()`) as Record<string, { n: number; top: string; blank: number; bad: number }>;
  for (const l of Object.keys(langs)) { expect(langs[l].top, l).toBe('+966'); expect(langs[l].blank, l).toBe(0); expect(langs[l].bad, l).toBe(0); expect(langs[l].n, l).toBeGreaterThan(100); }
  await page.evaluate('setLang("ar")');
  await expect.poll(async () => { await page.focus('#a-email'); await page.focus('#a-cc'); return page.evaluate(`document.getElementById('a-cc').options[0].textContent`); }).toBe('السعودية +966');
});

test('create account: a form with the Next chain and Done on the last box', async ({ page }) => {
  await boot(page);
  await page.evaluate('switchAuthMode("signup")');
  const a = await page.evaluate(`(()=>{const f=document.getElementById('auth-form'),g=id=>document.getElementById(id);
    return {tag:f.tagName,btn:f.querySelector('.auth-submit').type,
      auto:['a-first','a-last','a-email','a-phone','a-pwd'].map(i=>g(i).autocomplete),
      req:['a-first','a-last','a-email','a-phone','a-pwd','a-height','su-em-name','su-em-phone','su-em-rel'].every(i=>g(i).required&&g(i).getAttribute('aria-required')==='true'),
      hints:['a-first','a-last','a-email','a-phone','a-pwd','a-height','su-em-name','su-em-phone'].map(i=>g(i).getAttribute('enterkeyhint'))};})()`);
  expect(a).toEqual({ tag: 'FORM', btn: 'submit', auto: ['given-name', 'family-name', 'username', 'tel', 'new-password'], req: true,
    hints: ['next', 'next', 'next', 'next', 'next', 'next', 'next', 'done'] });
  // Next walks a screen's boxes; in a screen's last box it is Continue, which opens the next screen and takes the focus
  // there: to its first box with a mouse, to the screen itself on a phone (the keyboard would cover it at once)
  const at = () => page.evaluate('document.activeElement.id');
  const onScreen = (n: number, first: string) => expect.poll(() => page.evaluate(`(()=>{const a=document.activeElement,s=a&&a.closest('[data-su]');return s&&!s.hidden&&s.dataset.su==='${n}'&&(a===s||a.id==='${first}');})()`)).toBe(true);
  await page.fill('#a-first', 'Faisal'); await page.fill('#a-last', 'Babalghoum'); await page.click('#sgn-male');
  await page.focus('#a-first');
  await page.keyboard.press('Enter'); expect(await at()).toBe('a-last');
  await page.keyboard.press('Enter'); await onScreen(2, 'a-phone');
  await page.fill('#a-phone', '0508566560'); await page.fill('#a-email', 'faisal@example.com'); await page.fill('#a-pwd', 'Zq8xTselah');
  await page.focus('#a-phone');
  await page.keyboard.press('Enter'); expect(await at()).toBe('a-email');
  await page.keyboard.press('Enter'); expect(await at()).toBe('a-pwd');
  await page.keyboard.press('Enter'); await onScreen(3, 'a-height');
  await page.focus('#a-height');
  await page.keyboard.press('Enter'); expect(await at()).toBe('su-em-name');
  await page.keyboard.press('Enter'); expect(await at()).toBe('su-em-phone');
  await expect(page.locator('.field-err')).toHaveCount(0);       // Next never sent the form
  await expect(page.locator('#su-em2-add, #su-em2-name')).toHaveCount(0); // the second contact is offered in Account alone
});

test('create account: every mistake shows at once beside its box, the first one focused, no toast', async ({ page }) => {
  await boot(page);
  await page.evaluate('switchAuthMode("signup")');
  // a screen at a time (2026-12-30): Continue marks every mistake of its own screen, and of no other
  const marked = async (ids: string[]) => {
    for (const id of ids) {
      await expect(page.locator('#' + id), id).toHaveAttribute('aria-invalid', 'true');
      const d = await page.locator('#' + id).getAttribute('aria-describedby');
      await expect(page.locator('#' + d), id).toBeVisible();
    }
    await expect(page.locator('#auth-modal .field-err')).toHaveCount(ids.length);
  };
  await page.locator('.auth-submit').click();
  await marked(['a-first', 'a-last', 'sgn-row']);
  expect(await page.evaluate('document.activeElement.id')).toBe('a-first');
  await expect(page.locator('#toast-container .toast.error')).toHaveCount(0);
  await expect(page.locator('#auth-err')).toHaveText(await page.locator('#a-first-err').innerText());
  // each one leaves as its box is put right
  await page.fill('#a-first', 'Faisal');
  await expect(page.locator('#a-first-err')).toHaveCount(0);
  await page.click('#sgn-male');
  await expect(page.locator('#sgn-row-err')).toHaveCount(0);
  await expect(page.locator('#auth-modal .field-err')).toHaveCount(1);
  await page.fill('#a-last', 'Babalghoum');
  await page.locator('.auth-submit').click();
  await expect(page.locator('#a-phone')).toBeVisible();
  await expect(page.locator('#auth-modal .field-err')).toHaveCount(0);
  await page.fill('#a-email', 'bad-email');
  await page.fill('#a-phone', '123');
  await page.fill('#a-pwd', 'short');
  await page.locator('.auth-submit').click();
  await marked(['a-phone', 'a-email', 'a-pwd']);
  await expect(page.locator('#a-email-err')).toHaveText('That email address doesn’t look right.');
  expect(await page.evaluate('document.activeElement.id')).toBe('a-phone');
  await page.fill('#a-email', 'faisal@example.com'); await page.fill('#a-phone', '0508566560'); await page.fill('#a-pwd', 'Zq8xTselah');
  await page.locator('.auth-submit').click();
  await expect(page.locator('#a-height')).toBeVisible();
  await page.waitForFunction('Date.now()-(S._suAt||0)>=600'); // a screen that has just opened takes no second tap at once
  await page.focus('#su-em-phone');
  await page.keyboard.press('Enter');                             // Done on the last box sends the form
  await marked(['a-height', 'su-em-name', 'su-em-phone', 'su-em-rel', 'su-ack']);
  await page.click('#su-ack-box');
  await expect(page.locator('#su-ack-err')).toHaveCount(0);
  await expect(page.locator('#toast-container .toast.error')).toHaveCount(0);
});

test('create account: a box is checked when it is left, never while typing', async ({ page }) => {
  await boot(page);
  await page.evaluate('switchAuthMode("signup")');
  await page.locator('#a-first').pressSequentially('A');
  await expect(page.locator('.field-err')).toHaveCount(0);
  await page.focus('#a-last');
  await expect(page.locator('#a-first-err')).toBeVisible();
  await page.evaluate('_suShow(3)');
  await page.locator('#su-em-phone').pressSequentially('123');
  await expect(page.locator('#su-em-phone-err')).toHaveCount(0);
  await page.focus('#su-em-name');
  await expect(page.locator('#su-em-phone-err')).toBeVisible();
  await page.evaluate('_suShow(2)');
  await page.focus('#a-email');                                   // an empty box left alone stays quiet
  await page.focus('#a-pwd');
  await expect(page.locator('#a-email-err')).toHaveCount(0);
});

test('phone numbers: every way riders type one, in four scripts of digits', async ({ page }) => {
  await boot(page);
  const out = await page.evaluate(`(()=>{
    const forms=['0508727012','508727012','00966508727012','+966508727012','+966 50 872 7012','050-872-7012','(050) 872 7012','+966 (0)50 872 7012','966508727012',
      '\\u0660\\u0665\\u0660\\u0668\\u0667\\u0662\\u0667\\u0660\\u0661\\u0662','\\u06f0\\u06f5\\u06f0\\u06f8\\u06f7\\u06f2\\u06f7\\u06f0\\u06f1\\u06f2',
      '\\u0966\\u096b\\u0966\\u096e\\u096d\\u0968\\u096d\\u0966\\u0967\\u0968','\\u09e6\\u09eb\\u09e6\\u09ee\\u09ed\\u09e8\\u09ed\\u09e6\\u09e7\\u09e8'];
    const el=document.createElement('input');el.value=forms[11];fmtPhoneInput(el);
    return {norm:[...new Set(forms.map(f=>_normPhone(f,'+966')))],typed:el.value,digits:_asciiDigits('\\u0967\\u0968\\u0969 \\u09ea\\u09eb\\u09ec')};})()`);
  expect(out).toEqual({ norm: ['+966508727012'], typed: '050 872 7012', digits: '123 456' });
  // through the forms: sign-up's own number and the emergency contact's, typed in Bengali and Devanagari digits
  const calls = await captureRpc(page, 'customer_signup', [{ session_token: 'tok-new' }]);
  const em = await captureRpc(page, 'customer_set_emergency', true);
  await page.evaluate('switchAuthMode("signup")');
  await page.fill('#a-first', 'Faisal'); await page.fill('#a-last', 'Babalghoum');
  await page.evaluate('setSignupGender("male")');
  await page.locator('.auth-submit').click();                    // Continue
  await page.fill('#a-email', 'faisal@example.com');
  await page.fill('#a-phone', '০০৯৬৬ ৫০৮-৫৬৬ ৫৬০');
  await page.fill('#a-pwd', 'Zq8xTselah');
  await page.locator('.auth-submit').click();                    // Continue
  await page.fill('#a-height', '175');
  await page.fill('#su-em-name', 'Sara Ahmed'); await page.fill('#su-em-phone', '०५११ १२२ २३३'); await page.selectOption('#su-em-rel', 'sibling');
  await page.click('#su-ack-box');
  await page.locator('.auth-submit').click();
  await page.waitForFunction('document.getElementById("auth-modal").style.display==="none"');
  expect(calls[0].p_phone).toBe('+966508566560');
  expect(em[0].p_phone).toBe('+966511122233');
});

test('Remember me is a native checkbox', async ({ page }) => {
  await boot(page);
  const cb = page.locator('#rm-cb');
  await expect(cb).toHaveJSProperty('type', 'checkbox');
  await expect(cb).toBeChecked();
  await page.locator('#rm-lbl').click();
  await expect(cb).not.toBeChecked();
  expect(await page.evaluate('S.rememberMe')).toBe(false);
  expect(await page.evaluate(`getComputedStyle(document.querySelector('#rm-box svg')).display`)).toBe('none');
  await cb.focus();
  await page.keyboard.press('Space');
  await expect(cb).toBeChecked();
  expect(await page.evaluate('S.rememberMe')).toBe(true);
  expect(await page.evaluate(`document.getElementById('rm-row').getBoundingClientRect().height`)).toBeGreaterThanOrEqual(44);
});

test('the customer address draws no Staff Access button on sign-in or create account', async ({ page }) => {
  await boot(page);
  await expect(page.locator('#auth-modal .staff-access-btn')).toHaveCount(1);   // a preview or a local run keeps it
  await page.evaluate(`LIVE_HOSTS.push(location.hostname);document.body.classList.add('no-staff-entry');renderAuthModal()`);
  await expect(page.locator('#auth-modal .staff-access-btn')).toHaveCount(0);
  await page.evaluate('switchAuthMode("signup")');
  await expect(page.locator('#auth-modal .staff-access-btn')).toHaveCount(0);
  await expect(page.locator('#land-staff-btn')).toBeHidden();
});

test('the password eye and the privacy notice close are 44 px targets', async ({ page }) => {
  await boot(page);
  await page.evaluate('switchAuthMode("signup");_suShow(2)');
  const size = (sel: string) => page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});return Math.min(e.offsetWidth,e.offsetHeight);})()`); // the laid-out size: the box is still easing in
  expect(await size('#auth-modal .pw-eye')).toBeGreaterThanOrEqual(44);
  await page.evaluate('showPrivacyNotice()');
  expect(await size('.pv-x')).toBeGreaterThanOrEqual(44);
});
