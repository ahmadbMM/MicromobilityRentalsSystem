import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Behind the site (the admins' card on the Dashboard), Settings > Errors, > Renewals and > If the site is down, and the
// banner that names the company whose outage it is (2026-12-31, migration 20261231171400). Every name here is invented.
const NOW = '2026-09-24T17:30:00Z'; // Thursday, 8:30 PM in Riyadh
const TODAY = '2026-09-24';
type Call = { name: string; body: Record<string, unknown> };
const session = { id: TODAY, day: 'Thursday', session_date: TODAY, capacity: 12, status: 'open', location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 12 }), created_at: 1 };
const rider = { id: 'q1', session_id: TODAY, session_day: 'Thursday', session_date: TODAY, queue_num: 4, name: 'Sara Ali', status: 'waiting', paid: false, price: 57.5, type_preference: 'Road', size: 'M', height: 170, registered_at: '2026-09-15T10:00:00Z' };
const STATE = {
  ok: true, now: NOW, key: true,
  reports: {
    backup: { at: '2026-09-24T00:40:00Z', ok: false, data: { off: true } },
    nightly: { at: '2026-09-24T00:20:00Z', ok: true, data: { passed: 16204, failed: 0 } },
    uptime: { at: '2026-09-24T17:10:00Z', ok: false, data: { down: ['website'] } },
    pages: { at: '2026-09-24T01:50:00Z', ok: true, data: {} },
  },
  jobs: { n: 34, ran: 33, bad: [{ name: 'tidy-old-codes', st: 'failed', at: '2026-09-24T02:00:00Z' }], unknown: 0 },
  errors: { day: 41, usual: 12 },
  pages: [{ page: 'app', day: TODAY, ms: 4200, was: 3000, n: 7, slow: true }, { page: 'web', day: TODAY, ms: 2000, was: 2100, n: 7, slow: false }],
};
const ERRS = { ok: true, rows: [
  { key: 'a'.repeat(32), slow: false, solved: false, back: true, n: 9, people: 4, first: '2026-09-20T08:00:00Z', last: '2026-09-24T16:00:00Z', msg: 'TypeError: Failed to fetch', build: '0123456789', scr: ['customer/register'], dev: ['iphone'] },
  { key: 'b'.repeat(32), slow: false, solved: true, back: false, n: 1, people: 1, first: '2026-09-21T08:00:00Z', last: '2026-09-21T08:00:00Z', msg: 'x is not a function <b>', build: '', scr: ['staff/queue'], dev: ['computer'] },
] };
const RNW = { ok: true, rows: [{ id: 'r-example1', what: 'Shop licence', on: '2026-10-04', who: 'Office', paper: false }] };

async function staff(page: Page, fx: Record<string, unknown> = {}, lang = 'en') {
  await page.clock.setFixedTime(new Date(NOW));
  await stubSupabase(page, { sessions: [session], queue_entries: [rider], bikes: [], staff_options: [], 'rpc:staff_ops_state': STATE, 'rpc:staff_ops_bell': { ok: true, renew: [{ id: 'r-example1', what: 'Shop licence', on: '2026-10-04' }], slow: [STATE.pages[0]] }, 'rpc:staff_error_groups': ERRS, 'rpc:staff_renewals': RNW, ...fx });
  await unlockStaff(page);
  await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }, lang);
  const calls: Call[] = [];
  page.on('request', (r) => { const m = r.url().match(/\/rest\/v1\/rpc\/([^/?]+)/); if (m) { let body = {}; try { body = r.postDataJSON(); } catch { /* none */ } calls.push({ name: m[1], body }); } });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S._staffAuthed=true;S._opPins=[{name:'Spec Staff',has_pin:false}];S._opPinsAt=Date.now();`);
  return calls;
}
const settings = (page: Page, v: string) => page.evaluate(`S.setView='${v}';setStaffTab('settings')`);

test.describe('@staff:settings behind the site', () => {
  test('a copy that did not open is red, one that did says how many rows it held; what strangers reached is named to an admin alone', async ({ page }) => {
    const at = '2026-09-24T01:10:00Z', R = STATE.reports;
    const show = (reports: object) => page.evaluate(`S._ops.state.d.reports=${JSON.stringify(reports)};renderDashboard()`);
    await staff(page);
    await page.evaluate(`setStaffTab('dashboard')`);
    const card = page.locator('[data-dash="ops"]'), row = (t: string) => card.locator('.dash-row', { hasText: t });
    await expect(row('Our own copy of the database')).toContainText('None yet');
    await show({ ...R, backup: { at, ok: true, data: { opened: true, tables: 310, rows: 190412 } }, doors: { at, ok: true, data: { n: 0, open: [] } } });
    await expect(row('Our own copy of the database')).toContainText('Opened and counted. Rows: 190,412, 4:10 AM');
    await expect(row('Our own copy of the database').locator('.nt-dot-inline')).toHaveClass('nt-dot-inline');
    await expect(row('What strangers can reach')).toContainText('Only what is public, 4:10 AM');
    await expect(row('What strangers can reach').getByRole('button')).toHaveCount(0);
    await show({ ...R, backup: { at, ok: false, data: { opened: false, why: 'restore' } }, doors: { at, ok: false, data: { n: 2, open: ['example_table', 'example_fn'] } } });
    await expect(row('Our own copy of the database')).toContainText('Copied, but the copy did not open, 4:10 AM');
    await expect(row('Our own copy of the database').locator('.nt-dot-inline')).toHaveClass(/ red/);
    await expect(row('What strangers can reach')).toContainText('Open and should not be: 2, 4:10 AM');
    await row('What strangers can reach').getByRole('button', { name: 'What to do' }).click();
    await expect(page.getByRole('dialog').locator('.ops-list li')).toHaveText(['example_table', 'example_fn']);
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).last().click();
    // a night it could not tell is not a finding
    await show({ ...R, doors: { at, ok: false, data: { n: 0, open: [] } } });
    await expect(row('What strangers can reach')).toContainText('Failed, 4:10 AM');
    await expect(row('What strangers can reach').locator('.nt-dot-inline')).toHaveClass(/ warn/);
  });

  test('the card says how each job went: green only for one that has reported and is fine', async ({ page }) => {
    await staff(page);
    await page.evaluate(`setStaffTab('dashboard')`);
    const card = page.locator('[data-dash="ops"]'), row = (t: string) => card.locator('.dash-row', { hasText: t });
    await expect(row('Our own copy of the database')).toContainText('None yet');
    await expect(row('Our own copy of the database').locator('.nt-dot-inline')).toHaveClass(/ red/);
    await expect(row('Last night’s tests')).toContainText('16,204 passed, 3:20 AM');
    await expect(row('Last night’s tests').locator('.nt-dot-inline')).toHaveClass('nt-dot-inline');
    await expect(row('Both sites answer')).toContainText('No answer: the website, 8:10 PM');
    await expect(row('Timed jobs')).toContainText('33 of 34 ran');
    await expect(row('Errors on phones')).toContainText('41 in the last day, 12 on a usual day');
    await expect(row('Errors on phones').locator('.nt-dot-inline')).toHaveClass(/ warn/);
    // the look at what strangers can reach has not run either
    await expect(row('What strangers can reach')).toContainText('Not reported yet');
    // nothing has said which build went out: not known, and never green
    await expect(row('Version riders are on')).toContainText('Not reported yet');
    await expect(row('Version riders are on').locator('.nt-dot-inline')).toHaveClass(/ off/);
    await row('Timed jobs').getByRole('button', { name: 'What to do' }).click();
    await expect(page.getByRole('dialog')).toContainText('tidy-old-codes failed · 5 AM');
    await page.getByRole('dialog').locator('.ca-actions').getByRole('button', { name: 'Close' }).click();
    await row('Errors on phones').click();
    await expect(page).toHaveURL(/\/settings\/errors$/);
  });

  test('the key is made once and shown once; a database without the functions claims nothing', async ({ page }) => {
    const calls = await staff(page, { 'rpc:staff_ops_state': { ...STATE, key: false, reports: {} }, 'rpc:staff_ops_key_new': { ok: true, key: 'mmops_example' } });
    await page.evaluate(`setStaffTab('dashboard')`);
    const card = page.locator('[data-dash="ops"]');
    await expect(card.locator('.nt-dot-inline.off')).toHaveCount(6);
    await card.locator('[data-ops-do="key"]').first().click();
    expect(calls.some((c) => c.name === 'staff_ops_key_new')).toBe(false);
    await page.locator('#ops-key-new').click();
    await expect(page.locator('#ops-key')).toHaveValue('mmops_example');
    await expect(page.locator('#ops-key-new')).toHaveCount(0);
    await page.evaluate('_opsClose()');
    expect(await page.evaluate('document.body.innerHTML.includes("mmops_example")||JSON.stringify(localStorage).includes("mmops_example")')).toBe(false);
    await page.evaluate(`S._ops={state:{st:'no',at:Date.now()}};renderDashboard()`);
    await expect(card).toContainText('Waiting for the database update.');
    await expect(card.locator('.nt-dot-inline')).toHaveCount(0);
  });

  test('errors: one line a fault, in plain words, solved and opened again', async ({ page }) => {
    const calls = await staff(page, { 'rpc:staff_error_solve': { ok: true } });
    await settings(page, 'errors');
    const row = page.locator('tr[data-err]');
    await expect(row).toHaveCount(1);
    for (const w of ['No answer from the server', 'It came back', 'TypeError: Failed to fetch', 'Book, iPhone', 'Times: 9']) await expect(row).toContainText(w);
    await row.getByRole('button', { name: 'Solved' }).click();
    await expect(page.getByRole('button', { name: 'Solved 2' })).toBeVisible();
    expect(calls.find((c) => c.name === 'staff_error_solve')!.body).toEqual({ p_key: 'a'.repeat(32), p_on: true });
    await page.getByRole('button', { name: 'Solved 2' }).click();
    await expect(page.locator('tr[data-err]')).toHaveCount(2);
    await expect(page.locator('.erp-msg').nth(1)).toHaveText('x is not a function <b>'); // text, never markup
  });

  test('renewals: what is missing is said at its field, a save sends the row, the bell counts the days', async ({ page }) => {
    const calls = await staff(page, { 'rpc:staff_renewal_save': { ok: true } });
    await settings(page, 'renewals');
    await expect(page.locator('[data-rnw="r-example1"]')).toContainText('Days left: 10 · Office');
    await page.locator('#rnw-add').click();
    await page.locator('#rnw-save').click();
    await expect(page.locator('#rnw-what-err')).toHaveText('This field is required.');
    await page.locator('#rnw-what').fill('Example insurance');
    await page.locator('#rnw-on').fill('2027-01-10');
    await page.locator('#rnw-save').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const b = calls.find((c) => c.name === 'staff_renewal_save')!.body;
    expect(b).toEqual({ p_id: expect.stringMatching(/^[a-z0-9-]{8,40}$/), p_what: 'Example insurance', p_on: '2027-01-10', p_who: '', p_paper: null });
    const bell = await page.evaluate(`(()=>{const o={};_ntOffice((k,items)=>{o[k]=items;});return o;})()`) as Record<string, { id: string; txt: string }[]>;
    expect(bell.renew.map((x) => [x.id, x.txt])).toEqual([['r-example1|2026-10-04|30', 'Shop licence: Days left: 10']]);
    expect(bell.slowpage.map((x) => x.txt)).toEqual(['experiences.micromobility.sa: 4.2 s, 3.0 s the week before']);
    // 60, 30 and 7 days before are each news of their own, and the day it has run out
    expect(await page.evaluate('[60,31,30,8,7,0,-1].map(_opsStage)')).toEqual([60, 60, 30, 30, 7, 7, 'past']);
  });

  test('none of it is another role’s: no card, no Errors or Renewals, nothing asked', async ({ page }) => {
    await staff(page);
    const later = page.waitForRequest((r) => /staff_ops_|staff_error_groups|staff_renewals/.test(r.url()), { timeout: 1500 }).then(() => true, () => false);
    await page.evaluate(`S._ops=null;S.staffRole='manager';S.setView='errors';setStaffTab('settings')`);
    await expect(page.locator('#set-name')).toBeVisible();
    await expect(page.locator('[data-set-view="errors"],[data-set-view="renewals"]')).toHaveCount(0);
    await expect(page.locator('[data-set-view="down"]')).toBeVisible();
    await page.evaluate(`setStaffTab('dashboard')`);
    await expect(page.locator('[data-dash="ops"]')).toHaveCount(0);
    expect(await later).toBe(false);
  });
});

test.describe('@staff:settings if the site is down', () => {
  test('the page opens with no connection: the steps, tonight’s list and an empty place for the numbers', async ({ page, context }) => {
    await staff(page);
    await page.evaluate(`_loadStaffPart&&_loadStaffPart('settings')`).catch(() => {});
    await settings(page, 'account');
    await context.setOffline(true);
    await page.evaluate(`window.dispatchEvent(new Event('offline'));_updateConnUI()`);
    await page.locator('#conn-banner #conn-down').click();
    await expect(page).toHaveURL(/\/settings\/down$/);
    await expect(page.locator('[data-down="call"]')).toContainText('No numbers yet');
    await expect(page.locator('[data-down="list"]')).toContainText('Sara Ali');
    await expect(page.locator('[data-down="paper"] li')).toHaveCount(5);
    const html = await page.evaluate(`new Promise(ok=>{S._rxTap=h=>{ok(h);return true;};_downPrint();})`) as string;
    expect(html).toContain('Whom to call'); expect(html).toContain('Sara Ali'); expect(html).toContain('<th>Phone</th>');
  });

  test('admins write whom to call; a wrong number is refused; the numbers stay on the device and leave with the sign-out', async ({ page }) => {
    const calls = await staff(page, { 'rpc:staff_set_biz': { down_call: [{ n: 'Example person', r: 'The site', p: '0500000000' }] } });
    await settings(page, 'down');
    await page.locator('#dwn-edit').click();
    await expect(page.getByRole('dialog').getByLabel('Phone')).toHaveCount(3);
    await page.locator('#dwn-n-0').fill('Example person'); await page.locator('#dwn-r-0').fill('The site');
    await page.locator('#dwn-save').click();
    await expect(page.locator('#dwn-err-0')).toHaveText('Enter a phone number.');
    await page.locator('#dwn-p-0').fill('٠٥٠٠٠٠٠٠٠٠');
    await page.locator('#dwn-save').click();
    await expect(page.locator('[data-down="call"] a[href="tel:0500000000"]')).toBeVisible();
    expect(calls.find((c) => c.name === 'staff_set_biz')!.body).toEqual({ p_patch: { down_call: [{ n: 'Example person', r: 'The site', p: '0500000000' }] } });
    await page.evaluate(`S.staffOptions=null;renderSettings()`);
    await expect(page.locator('[data-down="call"]')).toContainText('Example person');
    await page.evaluate('_staffWipe()');
    expect(await page.evaluate(`localStorage.getItem('cq_down_call')`)).toBeNull();
  });

  test('in Arabic, for a desk account: the page stands, with no way to change the numbers', async ({ page }) => {
    await staff(page, {}, 'ar');
    await page.waitForFunction(`document.documentElement.lang==='ar'`);
    await page.evaluate(`S.staffRole='frontdesk'`);
    await settings(page, 'down');
    await expect(page.locator('[data-down="paper"]')).toContainText('استمرار العمل على الورق');
    await expect(page.locator('#dwn-edit')).toHaveCount(0);
  });
});

test.describe('@staff:offline whose outage it is', () => {
  const SB = 'https://status.supabase.com/api/v2/incidents.json', CF = 'https://www.cloudflarestatus.com/api/v2/incidents/unresolved.json';
  const inc = (o: Record<string, unknown>) => ({ name: 'Database connection errors', status: 'investigating', impact: 'major', created_at: '2026-09-24T15:10:00Z', ...o });
  const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
  async function pages(page: Page, supa: unknown, cf: unknown = { incidents: [] }) {
    const asked: { url: string; headers: Record<string, string> }[] = [];
    for (const [u, b] of [[SB, supa], [CF, cf]] as const) await page.route(u, async (r) => { asked.push({ url: r.request().url(), headers: r.request().headers() }); if (b === 503) await r.fulfill({ status: 503, headers: cors, body: 'no' }); else await r.fulfill({ status: 200, headers: cors, body: typeof b === 'string' ? b : JSON.stringify(b) }); });
    return asked;
  }
  const fail = (page: Page, n = 1) => page.evaluate(`(()=>{for(let i=0;i<${n};i++)S._netDown=S._svcTry([{error:{message:'TypeError: Failed to fetch'}},{status:503,error:{message:'Service Unavailable'}}]);_updateConnUI();})()`);

  test('after two failed tries, not one, the banner names it and the hour; nothing about us goes with the question', async ({ page }) => {
    await staff(page); await settings(page, 'account');
    const asked = await pages(page, { incidents: [inc({ status: 'resolved', created_at: '2026-09-24T10:00:00Z' }), inc({})] });
    await fail(page);
    expect(await page.evaluate('S._svc.at')).toBe(0); expect(asked).toEqual([]);
    await fail(page);
    await expect(page.locator('#conn-banner')).toContainText('Supabase has a problem since 6:10 PM. Check-ins, returns, payments and till sales are kept on this device and sent when it is back.');
    expect(asked.map((a) => a.url).sort()).toEqual([SB, CF]);
    for (const a of asked) { expect(a.headers.referer).toBeUndefined(); expect(a.headers.cookie).toBeUndefined(); expect(a.headers.authorization).toBeUndefined(); }
    // answered again: the sentence goes
    await page.evaluate(`S._netDown=S._svcTry([{data:[]},{data:[]}]);_updateConnUI()`);
    await expect(page.locator('#conn-banner')).toHaveCount(0);
  });

  test('another region’s fault, a small one elsewhere, or a page that cannot be read: nothing is claimed', async ({ page }) => {
    await staff(page); await settings(page, 'account');
    const asked = await pages(page, { incidents: [inc({ name: 'Errors in us-east-1' }), inc({ name: 'Dashboard is slow' })] }, { incidents: [inc({ name: 'Osaka', components: [{ name: 'Osaka, Japan - (KIX)' }], started_at: '2026-09-24T15:00:00Z' })] });
    await fail(page, 2);
    await expect.poll(() => asked.length).toBe(2);
    expect(await page.evaluate('_svcAsk()')).toBeNull();
    await expect(page.locator('#conn-banner')).toContainText('the server can’t be reached');
    await expect(page.locator('#conn-banner')).not.toContainText('has a problem');
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await pages(page, '<html>', 503);
    expect(await page.evaluate('_svcAsk()')).toBeNull();
    await fail(page);
    await expect(page.locator('#conn-banner')).not.toContainText('has a problem');
  });

  test('Cloudflare is named for a part this site stands on; a refused write or a rider’s page counts for nothing', async ({ page }) => {
    await staff(page); await settings(page, 'account');
    await pages(page, { incidents: [] }, { incidents: [inc({ components: [{ name: 'Pages' }], started_at: '2026-09-24T16:00:00Z' })] });
    await fail(page, 2);
    await expect(page.locator('#conn-banner')).toContainText('Cloudflare has a problem since 7 PM.');
    expect(await page.evaluate(`(()=>{S._svc=null;const no=[{status:403,error:{code:'42501',message:'permission denied'}},{status:403,error:{code:'42501',message:'permission denied'}}];return[S._svcTry(no),S._svcTry(no)];})()`)).toEqual([false, false]);
    expect(await page.evaluate(`(()=>{S._svc=null;S.view='customer';const r=[S._svcTry([]),S._svcTry([]),S._svcTry([])];S.view='staff';return r;})()`)).toEqual([false, false, false]);
  });
});
