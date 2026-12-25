import { test, expect, type Page, type Request } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// Care lists and numbers (the user, 2026-12-03: the customer experience study's S06-S10). The Care section's tab switch
// (builder A) calls _sftRender(host) and _cxReviewRender(host); here they are drawn into a host of the spec's own. The care
// RPCs (migration 20261203160000) are stubbed by name. Invented riders only; the clock is fixed.

const NOW = new Date('2099-05-13T20:00:00+03:00'); // a Wednesday
const day = (n: number) => new Date(Date.parse('2099-05-13T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
const slots = JSON.stringify({ _total: 20, _time: '20:00 - 22:00' });
const sess = (id: string, date: string, x: Record<string, unknown> = {}) => ({ id, day: 'Tuesday', session_date: date, capacity: 20, status: 'closed', created_at: 1, bike_slots: slots, ...x });
let n = 0;
const row = (sid: string, date: string, name: string, cid: string | null, status: string, x: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: `cccc${String(++n).padStart(4, '0')}-0000-4000-8000-000000000000`, session_id: sid, session_day: 'Tuesday', session_date: date, queue_num: n, name, phone: '0500000000',
  customer_id: cid, status, paid: true, price: 75, walk_in: !cid, registered_at: `${date}T15:00:00Z`, height: 175, type_preference: 'Road',
  checked_in_at: status === 'done' ? `${date}T17:05:00Z` : null, checked_out_at: status === 'done' ? `${date}T18:30:00Z` : null, ...x,
});
const cust = (id: string, name: string, x: Record<string, unknown> = {}) => ({ id, name, phone: '+966500000' + id.slice(-3).replace(/\D/g, '1').padStart(3, '1'), created_at: '2099-01-01T00:00:00Z', ...x });

async function boot(page: Page, fx: Fixtures) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { till_sessions: [], till_counts: [], workshop_jobs: [], workshop_job_events: [], ...fx });
  await unlockStaff(page);
  const rpcs: { fn: string; body: Record<string, unknown> }[] = [];
  page.on('request', (r: Request) => {
    const m = /\/rest\/v1\/rpc\/([^/?]+)/.exec(r.url());
    if (m && r.method() === 'POST') { let b: Record<string, unknown> = {}; try { b = r.postDataJSON() || {}; } catch { /* none */ } rpcs.push({ fn: m[1], body: b }); }
  });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`typeof _sftRows==='function'&&typeof _cxkRows==='function'`); // the cx and workshop parts are in
  return rpcs;
}
// A host as the Care section's tab body would be.
const host = (page: Page, fn: string) => page.evaluate(`(()=>{let h=document.getElementById('spec-care');if(!h){h=document.createElement('div');h.id='spec-care';document.body.prepend(h);}${fn}(h);})()`);

test.describe('@staff:care Care lists and numbers', () => {
  test('the first-timers use the last-seen copy People holds, and ask only for what moved once it is ten minutes old (full review 2026-12-22, sql03-7)', async ({ page }) => {
    const rpcs = await boot(page, { sessions: [], queue_entries: [], customers: [], staff_comments: [], 'rpc:staff_last_seen': [] });
    await page.waitForFunction(`typeof _lsEnsure==='function'`);
    const asked = () => rpcs.filter((r) => r.fn === 'staff_last_seen').map((r) => r.body);
    const n0 = asked().length;
    await page.evaluate(`S._lsMap={x:{seen:'2099-05-12T10:00:00Z',via:'app',signin:null}};S._lsHi='2099-05-12T10:00:00Z';S._lsAt=Date.now()-60000;S._lsBusy=false`);
    await host(page, '_sftRender');
    await page.waitForTimeout(300);
    expect(asked().length).toBe(n0);
    await page.evaluate(`S._lsAt=Date.now()-660000`);
    await host(page, '_sftRender');
    await expect.poll(() => asked().slice(n0)).toEqual([{ p_since: '2099-05-12T10:00:00Z' }]);
  });

  test('S06 silent first-timers: first ride 3 to 10 days ago, no rating, nothing booked, not seen since; ask on WhatsApp, save the answer', async ({ page }) => {
    const sessions = [sess('a', day(5)), sess('b', day(15)), sess('c', day(2)), sess('d', day(30)), sess('e', day(5), { event_kind: 'community', ride_kind: 'blood' })];
    const queue_entries = [
      row('a', day(5), 'Amal Silent', 'cust-a01', 'done'),
      row('a', day(5), 'Badr Rated', 'cust-a02', 'done', { rating_exp: 9, rated_at: `${day(5)}T20:00:00Z` }),
      row('a', day(5), 'Cara Seen', 'cust-a03', 'done'),
      row('b', day(15), 'Dina Older', 'cust-a04', 'done'),
      row('a', day(5), 'Ehab Booked', 'cust-a05', 'done'), row('c', day(2), 'Ehab Booked', 'cust-a05', 'waiting'),
      row('d', day(30), 'Fadi Regular', 'cust-a06', 'done'), row('a', day(5), 'Fadi Regular', 'cust-a06', 'done'),
      row('e', day(5), 'Gala Yoga', 'cust-a07', 'done', { type_preference: 'None' }), // a non-bike first session: no "first ride" message (review 2026-12-22, app76-1)
    ];
    const customers = [cust('cust-a01', 'Amal Silent', { nationality: 'SA' }), cust('cust-a02', 'Badr Rated'), cust('cust-a03', 'Cara Seen'), cust('cust-a04', 'Dina Older'), cust('cust-a05', 'Ehab Booked'), cust('cust-a06', 'Fadi Regular'), cust('cust-a07', 'Gala Yoga')];
    const rpcs = await boot(page, { sessions, queue_entries, customers, staff_comments: [], 'rpc:staff_last_seen': [{ id: 'cust-a03', seen_at: `${day(1)}T10:00:00Z`, via: 'app', signin_at: null }], 'rpc:staff_care_open': 41 });
    await host(page, '_sftRender');
    const rows = page.locator('#spec-care .sft-row');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Amal Silent');
    await expect(rows.first()).toContainText('5 days ago');
    // the question in the rider's language (a Saudi account: Arabic), the first name filled in, logged as care_ask
    const wa = rows.first().locator('a[data-wa-t="care_ask"]');
    const href = decodeURIComponent(await wa.getAttribute('href') || '');
    expect(href).toContain('مرحباً \u2066Amal\u2069'); // a Latin name keeps its order in Arabic: isolated (UX round, 2026-12-08)
    expect(href).toContain('جولتك الأولى');
    await rows.first().locator('.sft-lang').selectOption('fr');
    expect(decodeURIComponent(await rows.first().locator('a[data-wa-t="care_ask"]').getAttribute('href') || '')).toContain('Bonjour Amal');
    // Save answer: a note on the account, and with Complaint ticked a case from the first-timer
    await rows.first().getByRole('button', { name: 'Save answer' }).click();
    const dlg = page.locator('#confirm-modal [role="dialog"]');
    await expect(dlg).toBeVisible();
    const box = await dlg.boundingBox(), vp = page.viewportSize();
    expect(box && vp && Math.abs(box.x + box.width / 2 - vp.width / 2) < 12).toBeTruthy(); // centred
    // from now on the server holds the note, as it would
    await page.route(/\/rest\/v1\/staff_comments/, (r) => r.request().method() === 'GET'
      ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify([{ id: 9, created_at: NOW.toISOString(), kind: 'customer', target_id: 'cust-a01', body: 'The bike was too big for me', author_id: null, author_name: 'Spec Staff' }]) })
      : r.fallback());
    const note = page.waitForRequest((r) => /\/rest\/v1\/staff_comments/.test(r.url()) && r.method() === 'POST');
    await dlg.locator('#sft-a').fill('The bike was too big for me');
    await dlg.locator('#sft-c').check();
    await dlg.getByRole('button', { name: 'Save' }).click();
    expect((await note).postDataJSON()).toMatchObject({ kind: 'customer', target_id: 'cust-a01', body: 'The bike was too big for me' });
    await expect(dlg).toHaveCount(0);
    const open = rpcs.find((x) => x.fn === 'staff_care_open');
    expect(open && open.body).toMatchObject({ p_customer: 'cust-a01', p_source: 'first_timer', p_note: 'The bike was too big for me' });
    await expect(page.locator('#spec-care .sft-row .sft-ans')).toHaveText('Answered');
  });

  // Full review 2026-12-25 (app-16#1): the Friday Ride has no bike of ours and is a ride all the same.
  test('silent first-timers count a Friday Ride as a ride: a Friday-first rider is listed, a Friday regular is not', async ({ page }) => {
    const fri = { event_kind: 'community', ride_kind: 'fri' };
    const sessions = [sess('f1', day(5), fri), sess('f2', day(40), fri), sess('s1', day(4), { event_kind: 'community', ride_kind: 'saturday' })];
    const queue_entries = [row('f1', day(5), 'Hadi Friday', 'cust-a08', 'done', { type_preference: 'None' }),
      row('f2', day(40), 'Iman Regular', 'cust-a09', 'done', { type_preference: 'None' }), row('s1', day(4), 'Iman Regular', 'cust-a09', 'done')];
    await boot(page, { sessions, queue_entries, customers: [cust('cust-a08', 'Hadi Friday'), cust('cust-a09', 'Iman Regular')], staff_comments: [], 'rpc:staff_last_seen': [] });
    await page.waitForFunction('getQueue().length>0');
    expect(await page.evaluate(`_sftRows().map(r=>r.cid)`)).toEqual(['cust-a08']);
  });

  test('S07 the night report card: shares, lows and their causes, no-shows, collection; far from normal is red with a bell line', async ({ page }) => {
    const sessions = [sess('p1', day(28)), sess('p2', day(21)), sess('p3', day(14)), sess('p4', day(7)), sess('s0', day(0))];
    const good = (sid: string, d: string, k: number) => Array.from({ length: 6 }, (_, i) => row(sid, d, `Rider ${k}${i}`, `cust-${k}${i}`, 'done', { rating_exp: 9, rated_at: `${d}T20:00:00Z` }));
    const low = (c: string[]) => ({ rating_exp: 3, rating_bike: 3, rated_at: `${day(0)}T19:00:00Z`, rating_detail: { form: 'rental', s: { service: 3, bike: 3 }, why: {}, causes: c } });
    const queue_entries = [...good('p1', day(28), 1), ...good('p2', day(21), 2), ...good('p3', day(14), 3), ...good('p4', day(7), 4),
      row('s0', day(0), 'Tonight One', 'cust-t1', 'done', { rating_exp: 10, rated_at: `${day(0)}T19:00:00Z`, handed_at: `${day(0)}T17:09:00Z` }),
      row('s0', day(0), 'Tonight Two', 'cust-t2', 'done', { ...low(['waiting', 'bike_fault']), handed_at: `${day(0)}T17:15:00Z` }),
      row('s0', day(0), 'Tonight Three', 'cust-t3', 'done', low(['waiting'])),
      row('s0', day(0), 'Tonight Four', 'cust-t4', 'noshow', { checked_in_at: null, checked_out_at: null }),
    ];
    await boot(page, { sessions, queue_entries, customers: [] });
    await page.evaluate(`_eonOpen('s0',{})`);
    const card = page.locator('#eon-modal .nrc');
    await expect(card).toBeVisible();
    await expect(card).toHaveClass(/nrc-bad/);
    await expect(card.locator('.nrc-flag')).toHaveText('Far from a normal night');
    await expect(card).toContainText('33%');           // one 10 of three rated
    await expect(card).toContainText('3 rated');
    await expect(card.locator('.nrc-t').nth(1)).toContainText('2');   // two at 6 or under
    await expect(card.locator('.nrc-t').nth(1)).toContainText('Low (6 or under)');
    await expect(card).toContainText('Waiting 2');
    await expect(card).toContainText('Bike fault 1');
    await expect(card).toContainText('No-shows');
    await expect(card).toContainText('7 min');         // median of 4 and 10 minutes from check-in to handed
    // an ordinary night: no red
    expect(await page.evaluate(`_nrcCard(_sessGet('p4')).includes('nrc-bad')`)).toBe(false);
    // the bell, for admins: one line for tonight
    const lines = await page.evaluate(`(()=>{const o=[];_nrcBell((k,items)=>o.push(...items.map(x=>x.id+'|'+x.txt)),{queue:true});return o;})()`) as string[];
    expect(lines.length).toBe(1);
    expect(lines[0]).toMatch(/^nrc:s0\|.*far from a normal night$/);
    // Sessions' detail carries the same card
    await page.evaluate(`_eonClose();setStaffTab('sessions');S.sessView='list';selectSessionDetail('s0')`);
    await expect(page.locator('#tab-sessions .nrc')).toBeVisible();
  });

  test('S08 Workshop: Check before next ride lists the marked bikes with the rating, and Checked clears the mark', async ({ page }) => {
    const b = (id: string, name: string, x: Record<string, unknown> = {}) => ({ id, name, type: 'Road', size: 'M', status: 'available', check_due_at: null, check_due_why: null, off_floor_at: null, off_floor_why: null, ...x });
    const bikes = [b('k1', 'R-11', { check_due_at: `${day(1)}T19:00:00Z`, check_due_why: 'Bike score 3/10' }), b('k2', 'R-12', { status: 'maintenance', check_due_at: `${day(1)}T19:00:00Z`, off_floor_at: `${day(1)}T19:00:00Z`, off_floor_why: 'Two low bike scores in a row' }), b('k3', 'R-13')];
    const q = row('s1', day(1), 'Lina Haddad', 'cust-l1', 'done', { rating_bike: 3, rating_exp: 8, rated_at: `${day(1)}T19:00:00Z` });
    const report = { id: 7, created_at: `${day(1)}T19:00:00Z`, bike_id: 'k1', booking_id: q.id, customer_id: 'cust-l1', session_id: 's1', fault: 'other', note: 'Rating: The gears slipped', status: 'open', resolved_at: null, resolved_by: null, updated_at: `${day(1)}T19:00:00Z` };
    const rpcs = await boot(page, { sessions: [sess('s1', day(1))], queue_entries: [q], customers: [cust('cust-l1', 'Lina Haddad')], bikes, bike_reports: [report], 'rpc:staff_bike_check_clear': { ok: true, status: 'available' } });
    await page.evaluate(`setStaffTab('workshop')`);
    const pill = page.locator('#tab-workshop [data-ws-filter="check"]');
    await expect(pill).toHaveText('Check before next ride 2');
    await pill.click();
    const r1 = page.locator('#ws-list .cxk-row[data-cxk="k1"]'), r2 = page.locator('#ws-list .cxk-row[data-cxk="k2"]');
    await expect(page.locator('#ws-list .cxk-row')).toHaveCount(2);
    await expect(r1.locator('.ca-name')).toHaveText('R-11');
    await expect(r1).toContainText('Bike score 3/10');
    await expect(r1).toContainText('Lina Haddad');
    await expect(r1).toContainText('3/10');
    await expect(r1).toContainText('The gears slipped');
    await expect(r1.locator('.ca-status')).toHaveText('Check before next ride');
    await expect(r2.locator('.ca-status')).toHaveText('Off the floor');
    await expect(r2).toContainText('Two low bike scores in a row');
    const patch = page.waitForRequest((r) => /\/rest\/v1\/bike_reports/.test(r.url()) && r.method() === 'PATCH');
    await r1.getByRole('button', { name: 'Checked' }).click();
    expect((await patch).postDataJSON()).toMatchObject({ status: 'resolved' });
    await expect(r1).toHaveCount(0);
    expect(rpcs.find((x) => x.fn === 'staff_bike_check_clear')?.body).toEqual({ p_bike: 'k1' });
  });

  test('S09 Analytics > Customer experience: the weeks as tiles and a table, and every make-it-right given', async ({ page }) => {
    const wk = (w: string, o: Record<string, unknown>) => ({ week: w, rides: 40, rated: 30, rated_pct: 75, top: 20, top_pct: 66.7, low: 3, low_pct: 10, ft: 6, ft_back: 3, ft_back_pct: 50, contact_h: 5.5, opened: 3, closed: 2, causes: [], repeat_low: 0, ...o });
    const nums = [wk('2099-05-04', { top_pct: 60, causes: [{ k: 'size', n: 1 }] }), wk('2099-05-11', { top_pct: 70, causes: [{ k: 'waiting', n: 3 }, { k: 'bike_fault', n: 1 }], repeat_low: 1 })];
    const cases = [{ id: 5, created_at: `${day(2)}T19:00:00Z`, rider_name: 'Omar Kind', score: 4, remedy: 'half', remedy_code: 'CRAB2345', remedy_at: `${day(1)}T10:00:00Z`, remedy_by_name: 'Spec Staff' },
      { id: 6, created_at: `${day(2)}T19:00:00Z`, rider_name: 'No Remedy', score: 5, remedy: null }];
    const rpcs = await boot(page, { sessions: [], queue_entries: [], customers: [], 'rpc:staff_cx_numbers': nums, 'rpc:staff_care_cases': cases });
    await page.evaluate(`setStaffTab('analytics');setAnView('cx')`);
    const btn = page.locator('#tab-analytics .an-nav-btn[data-anview="cx"]');
    await expect(btn).toHaveText('Customer experience');
    const h = page.locator('#an-cx-host');
    await expect(h.locator('.cxv-t')).toHaveCount(8);
    await expect(h.locator('.cxv-t').nth(1)).toContainText('70%');
    await expect(h.locator('.cxv-t').nth(1)).toContainText('Gave 9 or 10');
    await expect(h.locator('.cxv-t').nth(1)).toContainText('+10');
    await expect(h.locator('.cxv-t').nth(4)).toContainText('5.5');
    await expect(h.locator('.cxv-t').last()).toContainText('Waiting 3');
    await expect(h.locator('.cxv-tbl tbody tr')).toHaveCount(2);
    await expect(h.locator('.cxv-rem tbody tr')).toHaveCount(1);
    await expect(h.locator('.cxv-rem')).toContainText('Omar Kind');
    await expect(h.locator('.cxv-rem')).toContainText('Half price');
    await expect(h.locator('.cxv-rem')).toContainText('CRAB2345');
    const ask = rpcs.find((x) => x.fn === 'staff_cx_numbers');
    expect(ask && ask.body).toMatchObject({ p_to: '2099-05-13' });
    expect(String(ask && ask.body.p_from)).toBe('2099-02-23'); // twelve weeks of Mondays
  });

  test('S10 weekly review: causes ranked with last week and the change, and what we changed', async ({ page }) => {
    const c = (id: number, d: string, causes: string[], cause: string | null = null) => ({ id, created_at: `${d}T16:00:00Z`, causes, cause, score: 4, status: 'new' });
    // this week (Mon 11 May): waiting x3, size x1; last week: waiting x1, size x2, staff x1
    const cases = [c(1, '2099-05-11', ['waiting']), c(2, '2099-05-12', ['waiting', 'size']), c(3, '2099-05-13', [], 'waiting'),
      c(4, '2099-05-05', ['size']), c(5, '2099-05-06', ['size', 'staff']), c(6, '2099-05-07', ['waiting'])];
    const changes = [{ id: 1, week: '2099-05-11', text: 'Two more staff at the bike desk', by_name: 'Sara Lead', created_at: '2099-05-12T08:00:00Z' }, { id: 2, week: '2099-05-04', text: 'Older line', by_name: 'Sara Lead', created_at: '2099-05-05T08:00:00Z' }];
    const rpcs = await boot(page, { sessions: [], queue_entries: [], customers: [], 'rpc:staff_care_cases': cases, 'rpc:staff_care_changes': changes, 'rpc:staff_care_change_add': 3 });
    await host(page, '_cxReviewRender');
    const t = page.locator('#spec-care .cxr-tbl tbody tr');
    await expect(t).toHaveCount(3);
    await expect(t.nth(0)).toHaveText(/Waiting\s*3\s*1\s*\+2/);
    await expect(t.nth(1)).toHaveText(/Wrong size\s*1\s*2\s*-1/);
    await expect(t.nth(2)).toHaveText(/Staff\s*0\s*1\s*-1/);
    await expect(page.locator('#spec-care .cxr-list li')).toHaveCount(1);
    await expect(page.locator('#spec-care .cxr-list')).toContainText('Two more staff at the bike desk');
    await page.locator('#cxr-new').fill('Seat posts checked before every night');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect.poll(() => rpcs.find((x) => x.fn === 'staff_care_change_add')?.body).toEqual({ p_week: '2099-05-11', p_text: 'Seat posts checked before every night' });
    // the week before
    await page.locator('#spec-care .cxr-wk button').first().click();
    await expect(t.nth(0)).toHaveText(/Wrong size\s*2/);
    await expect(page.locator('#spec-care .cxr-list')).toContainText('Older line');
    // cases from the Sunday before last week's Monday (the server reads the date at UTC midnight, 03:00 in Riyadh), and the
    // changes read for the week shown (bug hunt 2026-12-09, app71-5 / app71-6)
    expect(rpcs.find((x) => x.fn === 'staff_care_cases')?.body).toMatchObject({ p_since: '2099-05-03' });
    expect(rpcs.find((x) => x.fn === 'staff_care_changes')?.body).toEqual({ p_week: '2099-05-11' });
    await expect.poll(() => rpcs.filter((x) => x.fn === 'staff_care_changes').map((x) => x.body && x.body.p_week)).toContain('2099-05-04');
  });
});
