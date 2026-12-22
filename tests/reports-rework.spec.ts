import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
import { tapReports, lastReport, viewerFrame } from './helpers/reports';

// The reports rework (the user's decision page, 2026-11-12/13): three looks chosen report by report, the viewer inside
// the site with its number, Excel, CSV and PDF, money for admins only, the Reports section, one builder frame with team
// setups, and the chart kit with tables that line up.

const json = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
const D = '2099-02-08';
const sessions = [{ id: 's0', day: 'Sunday', session_date: D, capacity: 12, status: 'open', created_at: 1, bike_slots: null, location: 'JCC', addons: null }];
const qe = (id: string, num: number, name: string, extra: Record<string, unknown>) => ({
  id, session_id: 's0', session_day: 'Sunday', session_date: D, queue_num: num, name, phone: `05000000${num}`, customer_id: null,
  type_preference: 'Hybrid', registered_at: '2099-01-01T10:00:00Z', status: 'done', ...extra,
});
const queue_entries = [
  qe('e1', 4, 'Card Rider', { paid: true, price: 1000, pay_method: 'card' }),
  qe('e2', 5, 'Cash Rider', { paid: true, price: 310, pay_method: 'cash' }),
];

async function boot(page: Page, admin = true) {
  await stubSupabase(page, { sessions, queue_entries });
  await page.route(/\/rest\/v1\/rpc\/report_log_add/, (r) => r.fulfill({ status: 200, headers: json, body: JSON.stringify({ id: 7, no: 'MM-RPT-2099-00007' }) })); // after the stub: the last route wins
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  if (!admin) await page.evaluate(`S.staffRole='frontdesk';S._isAdmin=false`);
}
const shell = (rid: string, body: string) => `(async()=>{const h=await _reportShell({rid:'${rid}',kind:'K',title:'Sunday',subtitle:'8 Feb',body:${JSON.stringify(body)}});await _openReport(h);})()`;
const MONEY_BODY = '<div class="totals"><div class="total-item"><span class="total-num">2</span><span class="total-lbl">Riders</span></div><div class="total-item dark"><span class="total-num">SAR 1,310.00</span><span class="total-lbl">Collected</span></div></div><table><thead><tr><th>Name</th><th>Bike</th><th>Paid</th></tr></thead><tbody><tr><td>A</td><td>Road</td><td><span class="rp-amt">SAR 1,000.00</span></td></tr><tr><td>B</td><td>Hybrid</td><td><span class="rp-amt">SAR 310.00</span></td></tr></tbody></table>';

test.describe('@staff:reports the reports rework', () => {
  test('a report opens on the viewer inside the site, in the look picked for it, and takes its number on Print', async ({ page }) => {
    await boot(page);
    await page.evaluate(`window.open=()=>{window.__popup=1;return null;}`); // nothing may open a window
    await page.evaluate(shell('session', MONEY_BODY));
    const fr = await viewerFrame(page);
    expect(await fr.evaluate(() => document.documentElement.className)).toMatch(/\brx lk-a\b/);
    await expect(fr.locator('.rx-title h1')).toHaveText('Sunday');
    await expect(fr.locator('.rx-no').first()).toHaveText('—'); // no number until it is printed or saved
    await page.evaluate(`(()=>{const f=document.querySelector('#rx-modal .rx-frame');f.contentWindow.print=()=>{window.__printed=1;};})()`);
    await page.locator('#rx-modal [data-rx-act="print"]').click();
    await expect.poll(() => page.evaluate('window.__printed')).toBe(1);
    await expect(fr.locator('.rx-no').first()).toHaveText('MM-RPT-2099-00007');
    await expect(page.locator('#rx-modal .rx-vno')).toContainText('MM-RPT-2099-00007');
    expect(await page.evaluate('window.__popup')).toBeUndefined();
  });

  test('each report wears its own look: a close-out is a statement, the weekly KPIs lead with the money', async ({ page }) => {
    await boot(page);
    await tapReports(page);
    await page.evaluate(shell('close', MONEY_BODY));
    expect(await lastReport(page)).toMatch(/class="rx lk-b/);
    await page.evaluate(shell('weekly', MONEY_BODY));
    expect(await lastReport(page)).toMatch(/class="rx lk-c/);
    expect(await lastReport(page)).not.toMatch(/Reviewed by|mm-sign/); // no signature lines (Q6)
  });

  test('money is for admins: other staff get the sheet without amounts, and a money-only report does not open', async ({ page }) => {
    await boot(page, false);
    await tapReports(page);
    await page.evaluate(shell('session', MONEY_BODY));
    const html = await lastReport(page);
    expect(html).not.toContain('SAR 1,310.00'); // the money tile
    expect(html).not.toContain('SAR 310.00'); // the Paid column
    expect(html).toContain('<th>Bike</th>');
    expect(html).not.toContain('<th>Paid</th>');
    await page.evaluate(`S._rxTap=null`);
    await page.evaluate(shell('z', MONEY_BODY)); // the Z-report: all money, refused at the viewer
    await expect(page.locator('#toast-container')).toContainText('Admin only');
    await expect(page.locator('#rx-modal .rx-frame')).toHaveCount(0);
  });

  test('Excel is a real workbook read from the report, quantities as numbers', async ({ page }) => {
    await boot(page);
    await page.evaluate(`window.__x=[];const _B=window.Blob;window.Blob=function(p,o){window.__x.push({type:o&&o.type,parts:p});return new _B(p,o);};`);
    await page.evaluate(shell('session', MONEY_BODY));
    await viewerFrame(page);
    await page.locator('#rx-modal [data-rx-act="xlsx"]').click();
    await expect.poll(() => page.evaluate(`window.__x.some(b=>/spreadsheetml/.test(b.type||''))`)).toBe(true);
  });

  test('the Reports section lists every report by area; a money report only for admins', async ({ page }) => {
    await boot(page);
    await page.evaluate(`setStaffTab('reports')`);
    await expect(page.locator('#tab-reports .rp2-card[data-rp2="session"]')).toBeVisible();
    await expect(page.locator('#tab-reports .rp2-card[data-rp2="z"]')).toBeVisible();
    await page.locator('#rp2-q').fill('z-rep');
    await expect(page.locator('#tab-reports .rp2-card')).toHaveCount(1);
    await page.evaluate(`S.staffRole='frontdesk';S._isAdmin=false;renderReports()`);
    await page.locator('#rp2-q').fill('');
    await expect(page.locator('#tab-reports .rp2-card[data-rp2="z"]')).toHaveCount(0);
    await expect(page.locator('#tab-reports .rp2-card[data-rp2="day"]')).toBeVisible();
  });

  test('a favourite is drawn twice on All and each card answers with its own session (full review 2026-12-22, app73-1)', async ({ page }) => {
    const two = [...sessions, { ...sessions[0], id: 's1', day: 'Monday', session_date: '2099-02-09' }];
    await stubSupabase(page, { sessions: two, queue_entries, report_log: [], report_copies: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('reports')`);
    await page.waitForFunction('_rp2().logAt>0&&!_rp2().busy');
    await page.evaluate(`_rp2Fav('session')`);
    const cards = page.locator('#tab-reports .rp2-card[data-rp2="session"]');
    await expect(cards).toHaveCount(2); // under Favourites, and under its own area
    expect(await cards.locator('select').evaluateAll((els) => els.map((e) => e.id))).toEqual(['rp2-sf-session', 'rp2-s-session']); // one id each
    const pick = (i: number, v: string) => cards.nth(i).locator('select').evaluate((s, val) => { (s as HTMLSelectElement).value = val; s.dispatchEvent(new Event('change', { bubbles: true })); }, v);
    await pick(0, 's0'); // picked in the top card first ...
    await pick(1, 's1'); // ... then another in the lower one: the top card follows it
    await expect(cards.nth(0).locator('select')).toHaveValue('s1');
    await page.evaluate(`window.__sid='';showPrintReportOptions=()=>{window.__sid=S.sfSession;}`);
    await cards.nth(1).locator('.rp2-go').click();
    await expect.poll(() => page.evaluate('window.__sid')).toBe('s1'); // the lower card opened the session picked in it, not the top card's
  });

  test('Reprint follows Open, a money line with no copy says so once, a picked session survives the history coming in (bug hunt 2026-11-18)', async ({ page }) => {
    await stubSupabase(page, { sessions, queue_entries, report_log: [], report_copies: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('reports')`);
    await page.waitForFunction('_rp2().logAt>0&&!_rp2().busy');
    // a session picked in a card stays picked when the body is drawn again (the history or the automatic ones landing)
    await page.evaluate(`(()=>{const s=document.getElementById('rp2-s-session');s.value='s0';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await page.evaluate('_rp2Paint()');
    await expect(page.locator('#rp2-s-session')).toHaveValue('s0');
    // a colleague's lines: the account report is People's, and this account has no People
    const line = (id: number, report: string, money = false) => ({ id, no: `MM-RPT-2099-000${id}`, report, title: report, money, via: 'print', rows: 1, by_user: 'u9', by_name: 'Spec Colleague', at: '2099-02-01T10:00:00Z', opts: {} });
    await page.evaluate(`(()=>{const R=_rp2();R.log=${JSON.stringify([line(11, 'acc'), line(12, 'day'), line(13, 'monthly', true)])};R.logAt=Date.now();S._myView=['queue','sessions','reports'];R.area='hist';_rp2Paint();})()`);
    const rows = page.locator('#tab-reports .rp2-hist tbody tr');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0).getByRole('button')).toHaveCount(0); // no Reprint on a report this account cannot open
    await expect(rows.nth(1).getByRole('button', { name: 'Reprint' })).toBeVisible();
    await page.evaluate('_rp2Reprint(11)');
    await expect(page.locator('#toast-container')).toContainText('Admin only.');
    await expect(page.locator('#print-opts-modal .modal-box')).toHaveCount(0); // the accounts report builder never opened
    // an automatic money report whose copy is missing: said once, nothing remade
    await page.evaluate(`document.getElementById('toast-container').innerHTML=''`);
    await page.evaluate('_rp2Reprint(13)');
    await expect(page.locator('#toast-container .toast')).toHaveCount(1);
    await expect(page.locator('#toast-container')).toContainText("can't be made again");
  });

  test('the builder has the saved setups and draws the report beside the choices', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await boot(page);
    await page.evaluate(`S.sfSession='s0';setStaffTab('queue');showPrintReportOptions()`);
    await expect(page.locator('#print-opts-modal .rb-bar')).toBeVisible();
    await expect(page.locator('#print-opts-modal .rb-bar button', { hasText: 'Save for the team' })).toBeVisible();
    await expect.poll(() => page.evaluate(`(()=>{const f=document.querySelector('#print-opts-modal .rb-frame');return !!(f&&f.contentDocument&&f.contentDocument.querySelector('.rx-main'));})()`)).toBe(true);
    expect(await page.evaluate(`document.querySelectorAll('#rx-modal .rx-frame').length`)).toBe(0); // the preview is no report opened
  });

  test('the preview is drawn again after a tick and after a filter (bug hunt 2026-11-18)', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await boot(page);
    await page.evaluate(`S.sfSession='s0';setStaffTab('queue');S._repOpts=null;showPrintReportOptions()`);
    const prev = () => page.evaluate<string | null>(`(()=>{const f=document.querySelector('#print-opts-modal .rb-frame');const d=f&&f.contentDocument;const m=d&&d.querySelector('.rx-main');return m?[...m.querySelectorAll('th')].map(x=>x.textContent.trim()).join('|')+'#'+m.querySelectorAll('tbody tr').length:null;})()`);
    await expect.poll(prev).not.toBeNull();
    const first = await prev();
    await page.locator('#print-opts-modal [data-rep="cols:phone"]').click();
    await expect.poll(prev).not.toBe(first);
    const ticked = String(await prev());
    expect(ticked.length).toBeGreaterThan(String(first).length); // one more heading
    await page.evaluate(`_repSetFilter('fStatus','noshow')`);
    await expect.poll(prev).not.toBe(ticked);
    expect(await page.evaluate(`document.querySelectorAll('#rx-modal .rx-frame').length`)).toBe(0);
  });

  test('charts: round axis values, the latest point said, the numbers in a table; tables line quantities up', async ({ page }) => {
    await boot(page);
    const html = (await page.evaluate(`(async()=>{await _loadStaffPart('analytics');return _areaChart([{vals:[969,1938,2906,3875],label:'Collected',fill:true}],['1 Jan 2026','2 Jan 2026','3 Jan 2026','4 Jan 2026'],{unitPfx:'SAR '});})()`)) as string;
    expect(html).toContain('SAR 4,000'); // the top of a round scale, not SAR 3875
    expect(html).toContain('SAR 3,875'); // the end of the line says its value
    expect(html).toContain('class="ck-tv"'); // the numbers under the chart
    await page.evaluate(`(()=>{const d=document.createElement('div');d.id='ck-t';d.innerHTML='<table><thead><tr><th>Name</th><th>Rides</th><th>Booking no.</th></tr></thead><tbody><tr><td>A</td><td>12</td><td>40</td></tr><tr><td>B</td><td>3</td><td>41</td></tr></tbody></table>';document.body.appendChild(d);_ckAlignTables(d,true);})()`);
    expect(await page.locator('#ck-t th').nth(1).getAttribute('class')).toContain('ck-num');
    expect(await page.locator('#ck-t th').nth(2).getAttribute('class') || '').not.toContain('ck-num'); // a number that names something stays at the start
  });

  // the user, 2026-11-20: "in saturday roster report let the session selector only include saturday social rides"
  test('the Saturday roster picks from Saturday Social Rides alone, not the other community sessions', async ({ page }) => {
    const c = (id: string, ride_kind: string | null) => ({ ...sessions[0], id, session_date: D, event_kind: 'community', ride_kind });
    await stubSupabase(page, {
      sessions: [...sessions, c('sat1', 'saturday'), c('sw1', 'swim'), c('pm1', 'petromin'), c('rh1', 'runher'), c('yg1', 'yoga')],
      queue_entries,
    });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('reports')`);
    const opts = page.locator('#rp2-s-roster option');
    await expect(opts).toHaveCount(2); // "Pick a session" and the one Saturday ride
    expect(await opts.nth(1).getAttribute('value')).toBe('sat1');
    await expect(page.locator('#rp2-s-session option[value="sw1"]')).toHaveCount(1); // the session report still takes any session
  });
});
