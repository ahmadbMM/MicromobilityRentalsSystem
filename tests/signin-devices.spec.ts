import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// Signed-in devices, the password asked once more, who took a sheet, desk pictures behind short links, first names only and
// Settings > Personal data (2026-12-31, migration 20261231171300). All traffic is stubbed; every name is invented.
const ME = '11111111-1111-1111-1111-111111111111', DESK = '22222222-2222-2222-2222-222222222222';
const S1 = 'aaaaaaaa-0000-4000-8000-000000000001', S2 = 'aaaaaaaa-0000-4000-8000-000000000002', S3 = 'aaaaaaaa-0000-4000-8000-000000000003';
const NONE = { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function' } };
const ago = (min: number) => new Date(Date.now() - min * 6e4).toISOString();
const devs = () => ({ ok: true, rows: [
  { sid: S1, os: 'iphone', br: 'safari', first: ago(90000), last: ago(0), me: true, nw: false },
  { sid: S2, os: 'windows', br: 'chrome', first: ago(90000), last: ago(4000), me: false, nw: false },
  { sid: S3, os: 'android', br: 'chrome', first: ago(3), last: ago(1), me: false, nw: true }] });
const news = (o: Record<string, unknown> = {}) => ({ ok: true, dev: [], acc: [], ...o });
const team = [{ user_id: ME, email: 'noura@example.com', role: 'admin', modules_view: null, modules_edit: null, is_me: true },
  { user_id: DESK, email: 'sami@example.com', role: 'frontdesk', modules_view: null, modules_edit: null, is_me: false }];
const more = [{ user_id: ME, disabled_at: null, caps: null, display_name: 'Noura Admin', last_sign_in_at: ago(5) }, { user_id: DESK, disabled_at: null, caps: null, display_name: 'Sami Desk', last_sign_in_at: ago(50) }];
type Call = { name: string; body: Record<string, unknown> };
const rpcs = (page: Page) => {
  const calls: Call[] = [];
  page.on('request', (r) => { const m = /\/rest\/v1\/rpc\/(\w+)/.exec(r.url()); if (m && r.method() === 'POST') calls.push({ name: m[1], body: r.postDataJSON() || {} }); });
  return calls;
};
const sent = (calls: Call[], n: string) => calls.filter((c) => c.name === n).map((c) => c.body);
async function staff(page: Page, fx: Record<string, unknown> = {}, lang = 'en') {
  await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], staff_options: [], 'rpc:staff_device_seen': { ok: true }, 'rpc:staff_devices': devs(), 'rpc:staff_security_news': news(),
    'rpc:staff_device_end': { ok: true, n: 1, me: true, user: ME }, 'rpc:staff_team_list': team, 'rpc:staff_team_more': more, 'rpc:staff_team_pii_min': [], 'rpc:staff_operator_list': [], ...fx } as Fixtures);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S._staffAuthed=true;S.view='staff';S._opPins=[{name:'Spec Staff',has_pin:false}];S._opPinsAt=Date.now();`);
}
const yes = (page: Page) => page.locator('#confirm-modal .btn-red, #confirm-modal .btn-primary').first().click();

test.describe('@staff:team signed-in devices', () => {
  test('Settings lists them; Sign out ends one, Not me ends it and asks for a new password', async ({ page }) => {
    await staff(page);
    const calls = rpcs(page);
    await page.evaluate(`setStaffTab('settings')`);
    const rows = page.locator('#set-dv .dv-row');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('iPhone, Safari');
    await expect(rows.nth(0)).toContainText('This device, now');
    await expect(rows.nth(0).locator('button')).toHaveCount(0);
    await expect(rows.nth(1).locator('button')).toHaveText('Sign out');
    await expect(rows.nth(2)).toContainText('First seen');
    await expect(rows.nth(2).locator('button')).toHaveText('Not me');
    await rows.nth(1).locator('button').click();
    await yes(page);
    await expect.poll(() => sent(calls, 'staff_device_end')).toEqual([{ p_session: S2, p_user: null, p_not_me: false }]);
    await rows.nth(2).locator('button').click();
    await yes(page);
    await expect.poll(() => sent(calls, 'staff_device_end')[1]).toEqual({ p_session: S3, p_user: null, p_not_me: true });
    await expect(page.locator('#staff-newpwd')).toBeVisible();
  });
  test('Arabic, and everywhere else at once', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await staff(page, {}, 'ar');
    const calls = rpcs(page);
    await page.evaluate(`setStaffTab('settings')`);
    await expect(page.locator('#set-h-dv')).toHaveText('الأجهزة المسجّل الدخول منها');
    await page.locator('#set-dv #dv-all').click();
    await yes(page);
    await expect.poll(() => sent(calls, 'staff_device_end')).toEqual([{ p_session: null, p_user: null, p_not_me: false }]);
  });
  test('a database before the list shows none of it', async ({ page }) => {
    await staff(page, { 'rpc:staff_device_seen': NONE, 'rpc:staff_devices': NONE, 'rpc:staff_security_news': NONE });
    await page.evaluate(`setStaffTab('settings')`);
    await expect(page.locator('#set-h-prof')).toBeVisible();
    await expect(page.locator('#set-h-dv')).toHaveCount(0);
  });
  test('a sign-in ended elsewhere leaves at once', async ({ page }) => {
    await staff(page);
    await page.evaluate(`window.__out=0;lockStaff=()=>{window.__out++};`);
    await page.route('**/rest/v1/rpc/staff_device_seen*', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{"ok":true,"ended":true}' }));
    await page.evaluate(`S._dvB=false;_dvBeat(true)`);
    await expect.poll(() => page.evaluate('window.__out')).toBe(1);
  });
  test('the bell: my new device with Not me, somebody else’s for an admin, and the limits’ lines', async ({ page }) => {
    await staff(page, { 'rpc:staff_security_news': news({
      dev: [{ id: 'd1', uid: ME, me: true, os: 'android', br: 'chrome', at: ago(5), sid: S3, who: 'Noura Admin' }, { id: 'd2', uid: DESK, me: false, os: 'windows', br: 'edge', at: ago(9), sid: S2, who: 'Sami Desk' }],
      acc: [{ id: 'h1', kind: 'open', uid: DESK, who: 'Sami Desk', n: 64, what: null, at: ago(20) }, { id: 'x1', kind: 'export', uid: DESK, who: 'Sami Desk', n: 212, what: 'Accounts', at: ago(30) }] }) });
    const calls = rpcs(page);
    await page.evaluate('_dvBeat(true)');
    await page.waitForFunction('!!S._dvN');
    await page.evaluate(`{const s=_ntSeen();s.newdev=[];s.seeing=[];_ntSeenSave(s);}_ntSync();_ntOpen()`);
    const line = (k: string, i = 0) => page.locator(`#nt-panel .nt-it:has([data-nt="${k}"])`).nth(i);
    await expect(line('newdev')).toContainText('Signed in on a new Android phone, ');
    await expect(line('newdev').locator('.nt-act')).toHaveText('Not me');
    await expect(line('newdev', 1)).toContainText('Sami Desk signed in on a new Windows computer, ');
    await expect(line('seeing')).toContainText('Sami Desk opened 64 riders in one hour');
    await expect(line('seeing', 1)).toContainText('Sami Desk exported Accounts, 212 rows, ');
    await line('newdev').locator('.nt-act').click();
    await yes(page);
    await expect.poll(() => sent(calls, 'staff_device_end')).toEqual([{ p_session: S3, p_user: null, p_not_me: true }]);
    await page.locator('#staff-pwd-modal .pin-cancel').click();
    await page.evaluate(`_ntOpen()`);
    await line('seeing').locator('.nt-row').click();
    await expect.poll(() => page.evaluate('S.histView+"|"+(S._paS&&S._paS.who)')).toBe(`access|${DESK}`);
  });
  test('Team: a person’s devices for an admin, and first names only turned on', async ({ page }) => {
    await staff(page, { 'rpc:staff_set_pii_min': true });
    const calls = rpcs(page);
    await page.evaluate(`_acsGo('${DESK}')`);
    const win = page.locator('#tmx-modal [role="dialog"]');
    await expect(win.locator('#tmx-dv .dv-row')).toHaveCount(3);
    expect(sent(calls, 'staff_devices').at(-1)).toEqual({ p_user: DESK });
    await win.locator('#tmx-pm').click();
    await yes(page);
    await expect.poll(() => sent(calls, 'staff_set_pii_min')).toEqual([{ p_user: DESK, p_on: true }]);
    await expect(win.locator('#tmx-pm')).toBeChecked();
    await page.evaluate(`_tmxClose(true);_acsGo('${ME}')`);
    await expect(win.locator('#tmx-dv .dv-row').first()).toBeVisible();
    await expect(win.locator('#tmx-pm')).toHaveCount(0); // never one's own, never an admin's
  });
});

test.describe('@staff:community a rider’s devices', () => {
  const customers = [{ id: 'c1', name: 'Huda Saleh', email: 'huda@example.com', phone: '+966500000021', created_at: '2026-01-05T10:00:00Z' }];
  test('admins see them and sign the rider out everywhere; the desk sees nothing of it', async ({ page }) => {
    await staff(page, { customers, 'rpc:staff_customer_devices': { ok: true, any: true, rows: [{ os: 'iphone', br: 'safari', first: ago(9000), last: ago(5), nw: false }] }, 'rpc:staff_customer_sign_out': { ok: true } });
    const calls = rpcs(page);
    await page.waitForFunction('(S.customers||[]).length===1');
    await page.evaluate(`setStaffTab('customers');openAccountHistory('c1',false,'stats')`);
    await page.locator('#ah-dv button').click();
    await expect(page.locator('#ah-dv .dv-row')).toContainText('iPhone, Safari');
    await page.locator('#ah-dv-out').click();
    await yes(page);
    await expect.poll(() => sent(calls, 'staff_customer_sign_out')).toEqual([{ p_customer: 'c1' }]);
    await page.evaluate(`setStaffRole('frontdesk');openAccountHistory('c1',false,'stats')`);
    await expect(page.locator('#cust-modal')).toContainText('Huda Saleh');
    await expect(page.locator('#ah-dv')).toHaveCount(0);
  });
});

test.describe('@staff:team the password once more', () => {
  test('off: nothing is asked; on: riders are exported only after the password', async ({ page }) => {
    let ok = false;
    await staff(page, { 'rpc:staff_reauth_state': { ok: true, ask: true } });
    await page.route('**/rest/v1/rpc/staff_reauth', (r) => { ok = (r.request().postDataJSON() || {}).p_password === 'Right1234';
      return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(ok ? { ok: true } : { ok: false, error: 'password' }) }); });
    const csv = `_downloadCsv('riders.csv',[[t('repColName'),t('repColPhone')],['Huda Saleh','+966500000021']],'Riders')`;
    await page.evaluate(`window.__csv=[];URL.createObjectURL=b=>{b.text().then(x=>window.__csv.push(x));return 'blob:x';};HTMLAnchorElement.prototype.click=function(){};`);
    await page.evaluate(csv);
    await expect.poll(() => page.evaluate('window.__csv.length')).toBe(1);
    const last = (await page.evaluate('window.__csv[0]') as string).split('\n').pop()!;
    expect(last).toMatch(/^"Taken by Spec Staff, .+, 1 row, MicroMobility internal"$/);
    await page.evaluate(`_BIZ={...(_BIZ||{}),reauth_on:true};S.staffOptions={...S.staffOptions,biz:_BIZ}`);
    await page.evaluate(csv);
    await page.locator('#rau-pwd').fill('nope');
    await page.locator('#rau-go').click();
    await expect(page.locator('#rau-err')).toHaveText('That password is not right.');
    expect(await page.evaluate('window.__csv.length')).toBe(1);
    await page.locator('#rau-pwd').fill('Right1234');
    await page.locator('#rau-go').click();
    await expect.poll(() => page.evaluate('window.__csv.length')).toBe(2);
    await page.evaluate(csv);
    await page.locator('#rau-modal .pin-cancel').click();
    await expect(page.locator('#rau-modal')).toHaveCount(0);
    expect(await page.evaluate('window.__csv.length')).toBe(2);
  });
  test('the database asks: the box opens, and the same change is sent again', async ({ page }) => {
    await staff(page, { 'rpc:staff_reauth': { ok: true } });
    let n = 0;
    await page.route('**/rest/v1/rpc/staff_set_biz*', (r) => { n++; const h = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      return n === 1 ? r.fulfill({ status: 403, headers: h, body: '{"code":"42501","message":"REAUTH"}' }) : r.fulfill({ status: 200, headers: h, body: '{"approvers":["Noura Admin"]}' }); });
    const done = page.evaluate(`_bizSave({approvers:['Noura Admin']},'x').then(b=>b&&b.approvers)`);
    await page.locator('#rau-pwd').fill('Right1234');
    await page.locator('#rau-pwd').press('Enter');
    expect(await done).toEqual(['Noura Admin']);
    expect(n).toBe(2);
  });
  test('Business: the limits and the hours are empty, and one hour alone is refused', async ({ page }) => {
    await staff(page, { 'rpc:staff_access_state': { rule: false, accts: [] }, 'rpc:staff_set_biz': {} });
    const calls = rpcs(page);
    await page.waitForFunction('!!S._acs');
    await page.evaluate(`setStaffTab('settings');setSettingsView('business')`);
    await expect(page.locator('#biz-reauth_on')).not.toBeChecked();
    await expect(page.locator('#biz-see_max_h')).toHaveValue('');
    await expect(page.locator('#biz-exp_from')).toHaveValue('');
    await page.locator('#biz-exp_from').fill('08:00');
    await page.locator('#biz-save-signins').click();
    await expect(page.locator('#biz-err-signins')).toHaveText('Both hours are needed, or neither.');
    await page.locator('#biz-exp_to').fill('23:00');
    await page.locator('#biz-save-signins').click();
    await expect.poll(() => sent(calls, 'staff_set_biz')[0]).toMatchObject({ p_patch: { exp_from: '08:00', exp_to: '23:00', see_max_h: null, reauth_on: false } });
  });
});

test.describe('@staff:team sheets, pictures and the record of what is kept', () => {
  test('a report’s foot says who took it and how many rows; a sheet read back leaves the line out', async ({ page }) => {
    await staff(page);
    const foot = await page.evaluate(`(()=>{const d=new DOMParser().parseFromString(_reportShell({rid:'x',kind:'K',title:'T',body:'<table><thead><tr><th>a</th></tr></thead><tbody><tr><td>1</td></tr><tr><td>2</td></tr></tbody></table>'}),'text/html');return d.querySelector('.rx-by').textContent})()`);
    expect(foot).toMatch(/^Taken by Spec Staff, .+, 2 rows, MicroMobility internal$/);
    expect(await page.evaluate(`_reportShell({rid:'satposter',kind:'K',title:'T',body:''}).includes('rx-by')`)).toBe(false);
    await page.evaluate(`setStaffTab('bikes')`);
    await page.waitForFunction(`typeof _csvParse==='function'`);
    expect(await page.evaluate(`_csvParse('number,type\\n42,Hybrid\\n"Taken by A, 30 Dec 2026, 1 rows, MicroMobility internal"').length`)).toBe(2);
  });
  test('a desk picture opens by a signed link, an older one as before', async ({ page }) => {
    await staff(page);
    const got = await page.evaluate(`(async()=>{
      const asked=[];sb.storage={from:b=>({createSignedUrls:async(p,s)=>{asked.push([b,p,s]);return{data:p.map(x=>({path:x,signedUrl:'https://example.com/signed/'+x+'?token=t'})),error:null}}})};
      const h=document.createElement('div');document.body.appendChild(h);
      h.innerHTML=_outA('https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/authenticated/staffphotos/p/one.jpg')+_outA('https://example.com/photos/p/two.jpg');
      const before=h.querySelector('a').getAttribute('href');await new Promise(r=>setTimeout(r,400));
      return{asked,before,href:[...h.querySelectorAll('a')].map(a=>a.getAttribute('href')),src:[...h.querySelectorAll('img')].map(a=>a.getAttribute('src'))};})()`) as { asked: unknown[]; before: string | null; href: string[]; src: string[] };
    expect(got.before).toBeNull();
    expect(got.asked).toEqual([['staffphotos', ['p/one.jpg'], 300]]);
    expect(got.href).toEqual(['https://example.com/signed/p/one.jpg?token=t', 'https://example.com/photos/p/two.jpg']);
    expect(got.src).toEqual(got.href);
  });
  test('Personal data: the table for an admin and the Owner, not for the desk; Arabic', async ({ page }) => {
    await staff(page, { staff_options: [{ key: 'biz', items: { retention: { anon_years: 3, del_auto: true } } }], 'rpc:staff_data_register': { ok: true, purge_at: ago(600), purge: { staff_actions: 12, anon: 4 }, open_photos: 7, devices: true } });
    await page.evaluate(`setStaffTab('settings');setSettingsView('personal')`);
    const rows = page.locator('.pdr-tbl tbody tr');
    await expect(rows).toHaveCount(10);
    await expect(rows.first()).toContainText('Years without use: 3 or when a rider');
    await expect(rows.first()).toContainText('Accounts: 4');
    await expect(page.locator('#pdr-mv')).toHaveText('Older desk pictures that still open by their link: 7');
    const html = await page.evaluate(`new Promise(r=>{S._rxTap=h=>{r(h);return true;};_pdrPrint();})`) as string;
    expect(html).toContain('pdr-rep');
    await page.evaluate(`setLang('ar');setSettingsView('personal')`);
    await expect(page.locator('#pdr-h')).toHaveText('البيانات الشخصية');
    await page.evaluate(`setStaffRole('owner');setSettingsView('personal')`);
    await expect(rows).toHaveCount(10);
    await expect(page.locator('#pdr-move')).toHaveCount(0);
    await page.evaluate(`setStaffRole('frontdesk');setSettingsView('personal')`);
    await expect(page.locator('.pdr-tbl')).toHaveCount(0);
  });
});

test.describe('@customer:account a sign-in on a new device', () => {
  test('one line in Updates; Not me signs every other device out and opens the new-password box', async ({ page }) => {
    const NEW = 'ab'.repeat(24);
    await stubSupabase(page, { sessions: [], queue_entries: [], 'rpc:my_bookings': [], 'rpc:customer_updates_unread': { ok: true, n: 0, comm: 0 }, 'rpc:customer_updates': { ok: true, rows: [] },
      'rpc:customer_device_seen': { ok: true, n: 1 }, 'rpc:customer_signin_news': { ok: true, rows: [{ id: 5, at: ago(30), k: 'phone', unread: true }] },
      'rpc:customer_handoff_create': 'cd'.repeat(24), 'rpc:customer_sign_out_all': { ok: true, session_token: NEW } } as Fixtures);
    await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', birth_date: '1995-05-05' });
    const calls = rpcs(page);
    await page.goto('/');
    await waitForSb(page);
    await expect.poll(() => page.evaluate('_inbN()')).toBe(1);
    expect(sent(calls, 'customer_device_seen')[0]).toMatchObject({ p_id: 'c1', p_token: 'tok-spec', p_fresh: false, p_out: false });
    expect(String(sent(calls, 'customer_device_seen')[0].p_device)).toMatch(/^[0-9a-f]{32}$/);
    await page.evaluate(`setCustTab('account','updates')`);
    const row = page.locator('#inb-body .inb-row');
    await expect(row).toContainText('Signed in on a new phone');
    await row.locator('.inb-no').click();
    await page.locator('#confirm-modal .btn-red').click();
    await expect.poll(() => sent(calls, 'customer_signin_news').at(-1)).toMatchObject({ p_token: NEW, p_not_me: 5 });
    await expect(page.locator('#acc-pwd-modal .pg-box')).toBeVisible();
    await expect(page.locator('#inb-body .inb-no')).toHaveCount(0);
  });
});
