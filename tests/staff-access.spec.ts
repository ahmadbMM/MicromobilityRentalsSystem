import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Personal data and staff sign-in (2026-12-26, migration 20261226140000): who opened an account, deletion requests with
// their due day, sign-ins suspended because nobody used them, and the second step at sign-in. All traffic is stubbed.
const JSON_HDR = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' };
const ME = '11111111-1111-1111-1111-111111111111', DESK = '22222222-2222-2222-2222-222222222222', NONE = { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function' } };
const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const SHOTS = process.env.A17_SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const state = (o: Record<string, unknown> = {}) => ({ rule: false, accts: [{ u: ME, n: 'Noura Admin', r: 'admin', mfa: false, off: null, why: null },
  { u: DESK, n: 'Sami Desk', r: 'frontdesk', mfa: true, off: null, why: null }], ...o });
const rpcs = (page: Page) => {
  const calls: { name: string; body: Record<string, unknown> }[] = [];
  page.on('request', (r) => { const m = /\/rest\/v1\/rpc\/(\w+)/.exec(r.url()); if (m && r.method() === 'POST') calls.push({ name: m[1], body: r.postDataJSON() || {} }); });
  return calls;
};
async function staff(page: Page, fx: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], staff_options: [], 'rpc:staff_access_state': state(), 'rpc:staff_pii_reveal': true, ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S._opPins=[{name:'Spec Staff',has_pin:false}];S._opPinsAt=Date.now();`);
}
const customers = [
  { id: 'c1', name: 'Huda Saleh', email: 'huda@example.com', phone: '+966500000021', created_at: '2026-01-05T10:00:00Z', deletion_requested_at: ago(35) },
  { id: 'c2', name: 'Omar Nasser', email: 'omar@example.com', phone: '+966500000022', created_at: '2026-02-05T10:00:00Z', deletion_requested_at: ago(10) },
  { id: 'c3', name: 'Lina Harbi', email: 'lina@example.com', phone: '+966500000023', created_at: '2026-03-05T10:00:00Z', deletion_requested_at: null },
];

test.describe('@staff:community who opened an account', () => {
  test('opening an account is written down once, and an admin sees who did', async ({ page }) => {
    await staff(page, { customers, pii_reveals: [{ id: 2, at: ago(0), who: 'Sami Desk', via: 'view' }, { id: 1, at: ago(1), who: 'Noura Admin', via: 'call' }] });
    const calls = rpcs(page);
    await page.evaluate(`setStaffTab('customers');openAccountHistory('c1')`);
    await expect.poll(() => calls.filter((c) => c.name === 'staff_pii_reveal').length).toBe(1);
    expect(calls.find((c) => c.name === 'staff_pii_reveal')!.body).toMatchObject({ p_customer: 'c1', p_via: 'view', p_fields: [] });
    await page.evaluate(`closeCustomerProfile();openAccountHistory('c1',false,'stats')`);
    await page.locator('#ah-seen button').click();
    await expect(page.locator('#ah-seen .ca-row')).toHaveCount(2);
    await expect(page.locator('#ah-seen .ca-row').first()).toContainText('Sami Desk');
    await expect(page.locator('#ah-seen .ca-row').first()).toContainText('Opened');
    await expect(page.locator('#ah-seen .ca-row').nth(1)).toContainText('Called');
    expect(calls.filter((c) => c.name === 'staff_pii_reveal')).toHaveLength(1);
    await page.locator('#ah-seen').scrollIntoViewIfNeeded();
    await shot(page, 'seen-1280-en');
  });
  test('a server that does not know it is asked once, the desk sees no list, a first-names-only account writes nothing', async ({ page }) => {
    await staff(page, { customers, 'rpc:staff_pii_reveal': { __rpcError: { status: 400, code: '22023', message: 'BAD_VIA' } } });
    const calls = rpcs(page);
    await page.evaluate(`setStaffRole('frontdesk');S._piiMin=true;openAccountHistory('c3')`);
    await page.evaluate(`S._piiMin=false;openAccountHistory('c1')`);
    await page.waitForFunction('S._piiNoView===true');
    await expect(page.locator('#ah-seen')).toHaveCount(0);
    await page.evaluate(`openAccountHistory('c2')`);
    await expect(page.locator('#cust-modal')).toContainText('Omar Nasser');
    expect(calls.filter((c) => c.name === 'staff_pii_reveal').map((c) => c.body.p_customer)).toEqual(['c1']);
  });
});

test.describe('@staff:community deletion requests', () => {
  for (const [w, lang] of [[1280, 'en'], [390, 'ar']] as const) test(`the due day, the late one first, and the number on People (${w} ${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 860 });
    await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
    await staff(page, { customers });
    await page.waitForFunction('(S.customers||[]).length===3');
    await page.evaluate(`setStaffTab('customers');_amGo('amDelReq')`);
    const lines = page.locator('#am-cust-rows .am-row');
    await expect(lines).toHaveCount(2);
    await expect(lines.first()).toContainText('Huda Saleh');
    await expect(lines.first().locator('.am-deldue.is-late')).toContainText(lang === 'en' ? 'Overdue, was due' : 'متأخر');
    await expect(lines.nth(1).locator('.am-deldue')).toContainText(lang === 'en' ? /^due / : 'الموعد النهائي');
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="community"] .tab-badge')).toHaveText('2');
    await shot(page, `delreq-${w}-${lang}`);
  });
  test('Settings keeps the automatic answer off unless ticked, and a save carries it', async ({ page }) => {
    await staff(page, { 'rpc:staff_set_biz': { retention: { del_auto: true } } });
    const calls = rpcs(page);
    await page.evaluate(`S._staffAuthed=true;setStaffTab('settings');setSettingsView('business')`);
    await expect(page.locator('#ret-del')).not.toBeChecked();
    await page.locator('#ret-del').check();
    await page.locator('#ret-save').click();
    await expect.poll(() => calls.find((c) => c.name === 'staff_set_biz')?.body).toEqual({ p_patch: { retention: { del_auto: true } } });
  });
});

test.describe('@staff:team unused sign-ins and the second step', () => {
  const team = [{ user_id: ME, email: 'noura@example.com', role: 'admin', modules_view: null, modules_edit: null, is_me: true },
    { user_id: DESK, email: 'sami@example.com', role: 'frontdesk', modules_view: null, modules_edit: null, is_me: false }];
  const more = [{ user_id: ME, disabled_at: null, caps: null, display_name: 'Noura Admin', last_sign_in_at: ago(0) }, { user_id: DESK, disabled_at: ago(1), caps: null, display_name: 'Sami Desk', last_sign_in_at: ago(120) }];
  test('the bell names a suspended sign-in and opens the person, where Enable and the reset are', async ({ page }) => {
    const st = state(); Object.assign(st.accts[1], { off: ago(1), why: 'idle' });
    await staff(page, { 'rpc:staff_access_state': st, 'rpc:staff_team_list': team, 'rpc:staff_team_more': more, 'rpc:staff_operator_list': [], 'rpc:staff_set_disabled': true, 'rpc:staff_mfa_reset': true });
    const calls = rpcs(page);
    await page.waitForFunction('!!S._acs');
    expect(await page.evaluate(`_ntKinds().filter(x=>x.k==='acsidle').map(x=>x.items[0].txt)[0]`)).toBe('Sami Desk: sign-in suspended, nobody used it');
    await page.evaluate(`_acsGo('${DESK}')`);
    const win = page.locator('#tmx-modal [role="dialog"]');
    await expect(win).toContainText('Suspended, not used');
    await expect(win.locator('#tmx-dis')).toHaveText('Enable');
    await win.locator('#tmx-mfa').click();
    await shot(page, 'team-reset-1280-en');
    await page.locator('#confirm-modal .btn-red').click();
    await expect.poll(() => calls.find((c) => c.name === 'staff_mfa_reset')?.body).toEqual({ p_user: DESK });
  });
  test('the access review is in the bell 91 days after the last one, and opens its page', async ({ page }) => {
    const items = () => page.evaluate(`_ntKinds().filter(x=>x.k==='acsrev').flatMap(x=>x.items.map(i=>i.txt))`);
    await staff(page, { 'rpc:staff_team_list': team, 'rpc:staff_team_more': more });
    expect(await items()).toEqual([]); // never marked: quiet
    await page.evaluate(`S.staffOptions={...S.staffOptions,'biz.access_review':{at:'${ago(20)}',by:'Noura Admin'}}`);
    expect(await items()).toEqual([]);
    await page.evaluate(`S.staffOptions={...S.staffOptions,'biz.access_review':{at:'${ago(95)}',by:'Noura Admin'}}`);
    expect(await items()).toEqual(['Access review']);
    await page.evaluate(`_acsRevGo()`);
    await expect(page.locator('.pa-stamp.pa-due')).toContainText('Review due');
  });
  test('Business: the days are empty (off), and the rule names who has not set the second step up', async ({ page }) => {
    await staff(page, { 'rpc:staff_mfa_rule': { __rpcError: { status: 400, code: 'P0001', message: 'MFA_NOT_READY', details: 'Noura Admin' } } });
    await page.evaluate(`S._staffAuthed=true;setStaffTab('settings');setSettingsView('business')`);
    const card = page.locator('[data-biz-card="signins"]');
    await expect(card.locator('#biz-suspend_days')).toHaveValue('');
    await card.locator('#acs-rule').click();
    await page.locator('#confirm-modal .btn-primary').click();
    await expect(card.locator('#biz-err-signins')).toHaveText('Not set up yet by: Noura Admin');
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'business-1280-en');
  });
  test('the list arriving late never empties a box being typed in', async ({ page }) => {
    await staff(page);
    await page.evaluate(`S._staffAuthed=true;setStaffTab('settings');setSettingsView('business')`);
    await expect(page.locator('[data-biz-card="signins"]')).toBeVisible();
    await page.locator('#biz-group_ride_max').fill('3');
    await page.evaluate('S._acs=null;_acsRead(true)');
    await page.waitForFunction('!!S._acs');
    await expect(page.locator('#biz-group_ride_max')).toHaveValue('3');
  });
  test('a database before it shows none of it', async ({ page }) => {
    await staff(page, { 'rpc:staff_access_state': NONE });
    await page.evaluate(`S._staffAuthed=true;setStaffTab('settings');setSettingsView('business')`);
    await page.waitForFunction('S._acsGone===true');
    await expect(page.locator('[data-biz-card="limits"]')).toBeVisible();
    await expect(page.locator('[data-biz-card="signins"],#ret-del')).toHaveCount(0);
    await page.evaluate(`setSettingsView('account')`);
    await expect(page.locator('#set-mfa')).toHaveCount(0);
  });
});

// Supabase Auth with a second factor: the password gives an aal1 session, the right code an aal2 one.
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function auth(page: Page, o: { factor?: boolean; need?: boolean; role?: string }) {
  const seen: string[] = []; let on = !!o.factor;
  const user = () => ({ id: ME, aud: 'authenticated', email: 'noura@example.com', app_metadata: {}, user_metadata: {}, created_at: ago(300), ...(on ? { factors: [{ id: 'f1', factor_type: 'totp', status: 'verified', friendly_name: 'x', created_at: ago(9), updated_at: ago(9) }] } : {}) });
  const session = (aal: string) => { const exp = Math.floor(Date.now() / 1000) + 3600; return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ME, aal, exp, role: 'authenticated', session_id: 's1' })}.c2ln`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r-' + aal, user: user() }; };
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], staff_options: [], 'rpc:staff_access_state': state(), 'rpc:staff_pii_reveal': true,
    staff: [{ user_id: ME, role: o.role || 'admin', display_name: 'Noura Admin', photo: null, nt_off: [], mfa_need: !!o.need }] });
  await page.route(/\/auth\/v1\//, async (route) => {
    const r = route.request(), p = new URL(r.url()).pathname.replace(/.*\/auth\/v1/, ''), m = r.method();
    const ok = (body: unknown, status = 200) => route.fulfill({ status, headers: JSON_HDR, body: JSON.stringify(body) });
    if (m === 'OPTIONS') return ok({});
    seen.push(`${m} ${p}`);
    if (p === '/token') return ok(session(r.url().includes('refresh_token') && seen.includes('aal2') ? 'aal2' : 'aal1'));
    if (p === '/user') return ok(user());
    if (p === '/logout') return route.fulfill({ status: 204, headers: JSON_HDR });
    if (p === '/factors' && m === 'POST') return ok({ id: 'f1', type: 'totp', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h3v3H0zM6 0h3v3H6zM0 6h3v3H0zM4 4h2v2H4z"/></svg>', secret: 'ABCDEFGHJKLMNPQR', uri: 'otpauth://totp/x' } });
    if (p === '/factors/f1/challenge') return ok({ id: 'ch1', type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 });
    if (p === '/factors/f1/verify') {
      if (r.postDataJSON().code !== '123456') return ok({ code: 422, error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' }, 422);
      on = true; seen.push('aal2'); return ok(session('aal2'));
    }
    if (p === '/factors/f1' && m === 'DELETE') { on = false; return ok({ id: 'f1' }); }
    return ok({});
  });
  await page.goto('/');
  await waitForSb(page);
  return seen;
}
async function signIn(page: Page) {
  await page.evaluate('openPinModal()');
  await expect(page.locator('#staff-auth-email')).toBeFocused(); // the dialog takes the focus once, 50 ms after it is drawn
  await signInFields(page);
}
async function signInFields(page: Page) {
  await page.locator('#staff-auth-email').fill('noura@example.com');
  await page.locator('#staff-auth-pwd').fill('Passw0rd');
  await page.locator('#pin-modal .btn-primary').click();
}
const authed = (page: Page) => page.evaluate('!!S._staffAuthed');

test.describe('@staff:auth the second step at sign-in', () => {
  test('an account without one signs in as before', async ({ page }) => {
    const seen = await auth(page, {});
    await signIn(page);
    await page.waitForFunction(`S.view==='staff'&&S._staffAuthed`);
    await expect(page.locator('#mfa-modal')).toHaveCount(0);
    expect(seen.filter((x) => x.includes('factors'))).toEqual([]);
  });
  test('Remember me comes ticked and is kept; unticked, the device says so and the next sign-in opens unticked', async ({ page }) => {
    await auth(page, {});
    await page.evaluate('openPinModal()');
    const rm = page.locator('#pin-modal').getByRole('checkbox', { name: 'Remember me' });
    await expect(rm).toBeChecked();
    await page.locator('#pin-modal .cu-rm-row').click();
    await expect(rm).not.toBeChecked();
    await signInFields(page);
    await page.waitForFunction(`S.view==='staff'&&S._staffAuthed`);
    expect(await page.evaluate(`localStorage.getItem('cq_staff_keep')`)).toBe('0');
    await page.evaluate('openPinModal()');
    await expect(rm).not.toBeChecked();
    await page.locator('#pin-modal .cu-rm-row').click();
    await signInFields(page);
    await expect.poll(() => page.evaluate(`localStorage.getItem('cq_staff_keep')`)).toBe('1');
  });
  test('an enrolled account gives its code first; a wrong one is said, the right one opens the panel', async ({ page }) => {
    await auth(page, { factor: true });
    await signIn(page);
    const dlg = page.locator('#mfa-modal [role="dialog"]');
    await expect(dlg).toBeVisible();
    await expect(dlg.locator('.mfa-qr')).toHaveCount(0);
    expect(await authed(page)).toBe(false);
    await page.locator('#mfa-code').fill('000000');
    await page.locator('#mfa-code').press('Enter');
    await expect(page.locator('#mfa-err')).toContainText('That code is not right');
    await shot(page, 'code-1280-en');
    await page.locator('#mfa-code').fill('١٢٣ ٤٥٦'); // an Arabic keyboard's digits
    await page.locator('#mfa-go').click();
    await page.waitForFunction(`S.view==='staff'&&S._staffAuthed`);
    await expect(page.locator('#mfa-modal')).toHaveCount(0);
  });
  test('cancelled, nothing opens and the half-made session is dropped', async ({ page }) => {
    const seen = await auth(page, { factor: true });
    await signIn(page);
    await page.locator('#mfa-modal .pin-cancel').click();
    await expect.poll(() => seen.includes('POST /logout')).toBe(true);
    await expect(page.locator('#staff-auth-err')).toHaveText('');
    expect(await authed(page)).toBe(false);
    await expect.poll(() => page.evaluate(`Object.keys(localStorage).filter(k=>/auth-token$/.test(k)).length`)).toBe(0);
  });
  test('an admin the rule asks sets it up at the sign-in (390 ar)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await auth(page, { need: true });
    await signIn(page);
    await expect(page.locator('#mfa-modal .mfa-qr')).toBeVisible();
    await expect(page.locator('#mfa-key')).toHaveText('ABCD EFGH JKLM NPQR');
    await shot(page, 'enrol-390-ar');
    expect(await page.evaluate('document.documentElement.scrollWidth<=innerWidth')).toBe(true);
    await page.locator('#mfa-code').fill('123456');
    await page.locator('#mfa-go').click();
    await page.waitForFunction(`S.view==='staff'&&S._staffAuthed`);
  });
  test('a reload in the middle asks again, and the page stays shut', async ({ page }) => {
    await auth(page, { factor: true });
    await signIn(page);
    await expect(page.locator('#mfa-code')).toBeVisible();
    await page.evaluate(`localStorage.setItem('cq_staff','1')`); // a device unlocked before the account set it up
    await page.reload();
    await expect(page.locator('#mfa-code')).toBeVisible();
    await page.locator('#mfa-code').fill('123456');
    await Promise.all([page.waitForEvent('load'), page.locator('#mfa-go').click()]);
    await waitForSb(page);
    await page.waitForFunction('S._staffAuthed');
    await expect(page.locator('#mfa-modal')).toHaveCount(0);
  });
  test('Settings: set up, then turned off; the desk is not offered it', async ({ page }) => {
    const seen = await auth(page, {});
    await signIn(page);
    await page.waitForFunction(`S.view==='staff'&&S._staffAuthed`);
    await page.evaluate(`S._opPins=[{name:'Spec Staff',has_pin:false}];S._opPinsAt=Date.now();setStaffTab('settings');setSettingsView('account')`);
    await page.locator('#mfa-set').click();
    await expect(page.locator('#mfa-modal .mfa-qr')).toBeVisible();
    await shot(page, 'enrol-1280-en');
    await page.locator('#mfa-code').fill('123456');
    await page.locator('#mfa-go').click();
    await expect(page.locator('#mfa-off')).toBeVisible();
    await shot(page, 'settings-1280-en');
    await page.locator('#mfa-off').click();
    await page.locator('#confirm-modal .btn-red').click();
    await expect.poll(() => seen.includes('DELETE /factors/f1')).toBe(true);
    await expect(page.locator('#mfa-set')).toBeVisible();
    await page.evaluate(`setStaffRole('frontdesk');setStaffTab('settings')`);
    await expect(page.locator('#set-mfa')).toHaveCount(0);
  });
});

test.describe('the keys and the functions open to anybody', () => {
  test('a key that is no token never goes in Authorization, in any server function', () => {
    for (const f of ['booking-confirm', 'google-wallet', 'ics', 'pub', 'push-send', 'results-import', 'wallet-pass']) {
      const s = readFileSync(`functions/api/${f}.js`, 'utf8');
      expect(s, f).not.toMatch(/Bearer \$\{(ANON|SERVICE|service)\}/);
    }
    expect(readFileSync('display.js', 'utf8')).toContain("SUPABASE_KEY.indexOf('eyJ') === 0");
  });
  test('the page takes a publishable key: its requests carry it in apikey alone', async ({ page }) => {
    await stubSupabase(page, {});
    const heads: Record<string, string>[] = [];
    await page.route(/\/app\.js/, async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()).replace(/eyJhbGciOiJIUzI1NiIs[\w-]+\.[\w-]+\.[\w-]+/g, 'sb_publishable_spec') }); });
    page.on('request', (r) => { if (/\/rest\/v1\//.test(r.url())) heads.push(r.headers()); });
    await page.goto('/');
    await expect.poll(() => heads.length).toBeGreaterThan(0);
    for (const h of heads) { expect(h.apikey).toBe('sb_publishable_spec'); expect(h.authorization).toBeUndefined(); }
  });
  test('a new function says who may call it, and one open to anybody is on the list', async () => {
    const { anonProblems } = await import('../scripts/check-anon-functions.mjs' as string);
    const closed = { kind: 'default', name: '', file: 'a', grant: false, roles: ['public', 'anon', 'authenticated'] };
    const mk = (name: string) => ({ kind: 'create', name, file: 'b', args: '', body: '' });
    expect(anonProblems([mk('old_one')], [])).toHaveLength(1); // before: open to anybody by default
    expect(anonProblems([mk('old_one')], ['old_one'])).toEqual([]);
    expect(anonProblems([closed, mk('new_one')], [])[0]).toContain('says nowhere who may call it');
    expect(anonProblems([closed, mk('new_one'), { kind: 'grant', name: 'new_one', file: 'b', roles: ['authenticated'] }], [])).toEqual([]);
    expect(anonProblems([closed, mk('new_one'), { kind: 'grant', name: 'new_one', file: 'b', roles: ['anon'] }], [])[0]).toContain('anybody with the public key');
  });
});
