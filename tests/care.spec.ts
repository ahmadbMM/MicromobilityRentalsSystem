import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, stubRealtime, unlockStaff, waitForSb } from './helpers/supabase';

// Care (the user, 2026-12-03; migration 20261203160000): low ratings become cases. The staff section /care (list, overdue
// first, Filters behind the button, the centred case pop-up, the recovery message in the rider's language, Make it right on
// a second tap, Free for managers only), and the roster's mark: circuit AND Petromin, Settings' care_low, gone 90 days after
// the rating or once the case was looked after before tonight ("Looked after" on tonight's own night), and the held booking's
// chip. Invented riders only; the clock is fixed.

const DAY = '2099-05-05';
const PAST = '2099-04-28';
const NOW = new Date(`${DAY}T20:00:00+03:00`);
const slots = JSON.stringify({ _total: 20, _time: '20:00 - 22:00' });
const sess = (id: string, date: string, extra: Record<string, unknown> = {}) => ({
  id, day: 'Tuesday', session_date: date, capacity: 20, status: 'open', created_at: 1, bike_slots: slots, ...extra,
});
const id = (n: number) => `cccc${String(n).padStart(4, '0')}-0000-4000-8000-000000000000`;
const row = (rid: string, sid: string, date: string, qn: number, name: string, status: string, cid: string | null, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: rid, session_id: sid, session_day: 'Tuesday', session_date: date, queue_num: qn, name, phone: '0500000000', customer_id: cid, group_id: null,
  status, paid: true, price: 75, walk_in: !cid, registered_at: `${date}T15:00:00Z`, height: 175, type_preference: 'Road', size: 'M', ...extra,
});
const cust = (cid: string, name: string) => ({ id: cid, name, phone: '0500000011', height: 175, created_at: '2099-01-01T00:00:00Z' });
const rated = (bike: number, service: number, at = `${PAST}T21:00:00Z`) => ({
  rating_bike: bike, rating_exp: service, rated_at: at, rating_detail: { form: 'rental', s: { service, bike }, why: { bike: 'Chain slipped' } },
});

const kase = (n: number, extra: Record<string, unknown> = {}) => ({
  id: n, created_at: `${PAST}T21:00:00Z`, entry_id: null, customer_id: `cust-${n}`, session_id: 'p0', ride_kind: 'jcc', source: 'rating', score: 5,
  causes: [], cause: null, rider_text: 'The bike was too big for me', status: 'new', owner_id: null, owner_name: null,
  due_at: '2099-05-06T21:00:00Z', contact_way: 'whatsapp', escalated: false, remedy: null, remedy_code: null, promise: null, reply: null,
  unclear: false, rider_name: `Rider ${n}`, phone: '0500000123', lang_pref: 'en', bike_type: 'Road', bike_size: 'M', session_date: PAST, ...extra,
});
const CASES = [
  kase(1, { rider_name: 'Lina Late', score: 3, due_at: '2099-04-29T21:00:00Z', causes: ['size'] }),          // overdue
  kase(2, { rider_name: 'Nour New', score: 6, created_at: '2099-05-05T10:00:00Z', lang_pref: 'ar' }),
  kase(3, { rider_name: 'Cara Contacted', status: 'contacted', owner_name: 'Spec Staff', escalated: true, score: 2 }),
];

async function bootCare(page: Page, cases = CASES, calls: Array<{ fn: string; body: Record<string, unknown> }> = []) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { queue_entries: [], sessions: [], bikes: [], customers: [], 'rpc:staff_care_cases': cases,
    'rpc:staff_owner_choices': [{ user_id: '11111111-1111-4111-8111-111111111111', name: 'Spec Staff' }] });
  await page.route(/\/rest\/v1\/rpc\/(staff_care_set|staff_care_remedy)\b/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1], body = route.request().postDataJSON();
    calls.push({ fn, body });
    const x = cases.find(c => c.id === body.p_id)!;
    const out = fn === 'staff_care_remedy' ? { ok: true, kind: body.p_kind, code: body.p_kind === 'hold' ? null : 'CRAB23CD' }
      : { ...x, ...(body.p_patch.contacted ? { status: 'contacted' } : {}), ...(body.p_patch.status ? { status: body.p_patch.status } : {}) };
    await route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(out) });
  });
  await stubRealtime(page);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('care')`);
  await page.waitForFunction(`typeof _crOpen==='function'&&!!document.querySelector('#tab-care .cr-row')`);
}

test.describe('@staff:care the Care section', () => {
  test('lists the new cases overdue first, red, with Filters behind the button', async ({ page }) => {
    await bootCare(page);
    const rows = page.locator('#tab-care .cr-row');
    await expect(rows).toHaveCount(2);                                   // New: the contacted one is under its own pill
    await expect(rows.first()).toContainText('Lina Late');
    await expect(rows.first()).toHaveClass(/cr-late/);
    await expect(rows.first()).toContainText('overdue');
    await expect(rows.first()).toContainText('Wrong size');
    await expect(rows.nth(1)).not.toHaveClass(/cr-late/);
    await expect(page.locator('#tab-care .filter-toggle.f-show')).toBeVisible();
    await expect(page.locator('#fm-cr')).not.toHaveClass(/open/);
    await page.locator('#tab-care .filter-pill', { hasText: 'All' }).first().click();
    await expect(rows).toHaveCount(3);
    await expect(rows.filter({ hasText: 'Cara Contacted' })).toContainText('Manager call');
  });

  test('the rows take the desk\'s card in dark, and a staff box shows its tick in light (bug hunt 2026-12-09)', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cq_staff_theme', 'dark'));
    await bootCare(page);
    const bg = await page.locator('#tab-care .cr-row:not(.cr-late)').first().evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).not.toBe('rgb(255, 255, 255)');
    // light desk: inputs are appearance:none site-wide, so a plain staff checkbox must ask for the native box back
    const ap = await page.evaluate(() => {
      document.documentElement.removeAttribute('data-staff-theme');
      const i = document.createElement('input'); i.type = 'checkbox'; document.querySelector('#tab-care')!.appendChild(i);
      const v = getComputedStyle(i).appearance; i.remove(); return v;
    });
    expect(ap).not.toBe('none');
  });

  test('a case opens centred; Call leads for a 1 to 4; the sorry message is in their language and marks the case Contacted', async ({ page }) => {
    const calls: Array<{ fn: string; body: Record<string, unknown> }> = [];
    await bootCare(page, CASES, calls);
    await page.locator('#tab-care .cr-row', { hasText: 'Lina Late' }).click();
    const dlg = page.locator('#confirm-modal [role="dialog"]');
    await expect(dlg).toBeVisible();
    const box = await dlg.boundingBox(), vp = page.viewportSize();
    expect(box && vp && Math.abs(box.x + box.width / 2 - vp.width / 2) < 12).toBeTruthy();
    await expect(dlg).toContainText('The bike was too big for me');
    await expect(dlg.locator('a[href^="tel:"]')).toHaveClass(/btn-primary/);
    const wa = dlg.locator('a[href^="https://wa.me/"]');
    await expect(wa).toHaveClass(/btn-secondary/);
    const href = decodeURIComponent((await wa.getAttribute('href'))!);
    expect(href).toContain('Hi Lina,');
    expect(href).toContain('“The bike was too big for me”');
    expect(href).toContain('Spec, MicroMobility');
    await page.evaluate(`window.open=()=>null`);
    await wa.evaluate((a: HTMLAnchorElement) => { a.removeAttribute('target'); a.addEventListener('click', e => e.preventDefault()); });
    await wa.click();
    await expect.poll(() => calls.filter(c => c.fn === 'staff_care_set').length).toBe(1);
    expect(calls[0].body).toEqual({ p_id: 1, p_patch: { contacted: true } });
    // Nour wrote her rating in Arabic: the message is Arabic, and a 6 leads with WhatsApp
    await page.evaluate(`_crOpen(2)`);
    await expect(dlg.locator('a[href^="https://wa.me/"]')).toHaveClass(/btn-primary/);
    expect(decodeURIComponent((await dlg.locator('a[href^="https://wa.me/"]').getAttribute('href'))!)).toContain('مرحباً \u2066Nour\u2069،'); // the name isolated in Arabic (UX round, 2026-12-08)
  });

  test('make it right takes a second tap, and Free is for managers and admins only', async ({ page }) => {
    const calls: Array<{ fn: string; body: Record<string, unknown> }> = [];
    await bootCare(page, CASES, calls);
    await page.evaluate(`S.staffRole='admin';_crOpen(1)`);
    const dlg = page.locator('#confirm-modal [role="dialog"]');
    await expect(dlg.locator('.cr-fix button')).toHaveText(['Hold a bike', 'Half price', 'Free ride']);
    await dlg.locator('.cr-fix button', { hasText: 'Half price' }).click();
    await expect(dlg.locator('.cr-fix button.btn-red')).toHaveText('Tap again to confirm');
    expect(calls.filter(c => c.fn === 'staff_care_remedy')).toHaveLength(0);
    await dlg.locator('.cr-fix button.btn-red').click();
    await expect.poll(() => calls.filter(c => c.fn === 'staff_care_remedy').length).toBe(1);
    expect(calls.find(c => c.fn === 'staff_care_remedy')!.body).toEqual({ p_id: 1, p_kind: 'half' });
    await page.evaluate(`S.staffRole='frontdesk';_crOpen(1)`);
    await expect(dlg.locator('.cr-fix button')).toHaveText(['Hold a bike', 'Half price']);
  });

  test('the recovery message says what was done', async ({ page }) => {
    await bootCare(page);
    const txt = await page.evaluate(`_crSorryText({...CASES_X, remedy:'half', remedy_code:'CRAB23CD'})`.replace('CASES_X', JSON.stringify(CASES[0]))) as string;
    expect(txt).toContain('Your next ride is half price with the code CRAB23CD.');
    const hold = await page.evaluate(`_crSorryText({...CASES_X, remedy:'hold', lang_pref:'fr'})`.replace('CASES_X', JSON.stringify(CASES[0]))) as string;
    expect(hold).toContain('Nous vous garderons un Road M pour votre prochaine sortie.');
    const none = await page.evaluate(`_crSorryText(CASES_X)`.replace('CASES_X', JSON.stringify(CASES[0]))) as string;
    expect(none.split('\n').filter(l => l.trim())).toHaveLength(4); // hi, what they wrote, sorry, signed: no empty "done" line
  });
});

// ── the roster ──
const [A, B, PA, PB] = [1, 2, 4, 5].map(id);
async function bootRoster(page: Page, opts: { marks?: unknown[]; kind?: string; ratedAt?: string; extraRows?: Record<string, unknown>[] } = {}) {
  await page.clock.setFixedTime(NOW);
  const k = opts.kind ? { event_kind: 'community', ride_kind: opts.kind } : {};
  const sessions = [sess('p0', PAST, { status: 'closed', ...k }), sess('s0', DAY, k)];
  const rows = [
    row(A, 's0', DAY, 1, 'Amal Road', 'waiting', 'cust-amal'),
    row(B, 's0', DAY, 2, 'Badr Held', 'waiting', 'cust-badr', { care_hold_case: 9, to_reserve: true, type_preference: 'Hybrid', size: 'L' }),
    row(PA, 'p0', PAST, 1, 'Amal Road', 'done', 'cust-amal', rated(3, 9, opts.ratedAt)),
    row(PB, 'p0', PAST, 2, 'Badr Held', 'done', 'cust-badr', rated(9, 9)),
    ...(opts.extraRows || []),
  ];
  await stubSupabase(page, { queue_entries: rows, sessions, bikes: [], customers: [cust('cust-amal', 'Amal Road'), cust('cust-badr', 'Badr Held')],
    till_sessions: [], till_counts: [], 'rpc:staff_care_marks': opts.marks || [] });
  await stubRealtime(page);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('queue');setSfSession('s0')`);
  await page.waitForFunction(`typeof _lrOf==='function'&&!!_qGet('${A}')`);
}
const mark = (page: Page) => page.evaluate(`(h=>h?{v:h.v,la:h.la}:null)(_lrOf(_qGet('${A}')))`) as Promise<{ v: number; la: boolean } | null>;

test.describe('@staff:care Care, the full review of 2026-12-22', () => {
  test('the rail\'s poll reads the cases again only when one changed (staff_care_counts)', async ({ page }) => {
    await bootCare(page);
    let sig = '3|3|1', n = 0;
    await page.route(/\/rest\/v1\/rpc\/staff_care_counts\b/, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ n: 2, late: true, sig }) }));
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_care_cases')) n++; });
    const poll = () => page.evaluate(`(async()=>{S._crCAt=0;await _crCount();return[S._crN,S._crLate,S._crRows.length];})()`);
    expect(await poll()).toEqual([2, true, 3]);
    expect(n).toBe(1);
    expect(await poll()).toEqual([2, true, 3]);
    expect(n).toBe(1);
    sig = '4|4|2';
    await poll();
    expect(n).toBe(2);
  });

  test('a view-only account reads the cases: Care\'s reads pass the read-only guard', async ({ page }) => {
    await bootCare(page);
    expect(await page.evaluate(`['staff_care_cases','staff_care_counts','staff_care_marks','staff_store_report','staff_ask_pending'].every(_roOkRpc)`)).toBe(true);
    await page.evaluate(`(async()=>{setStaffRole('owner');S._cr=null;S._crRows=null;await _crLoad(true);})()`);
    expect(await page.evaluate(`!!S._crErr`)).toBe(false);
    await expect(page.locator('#tab-care .cr-row')).toHaveCount(2);
  });

  test('Settings saved before the owners list came keeps the default owner, and the list then offers it picked', async ({ page }) => {
    await bootCare(page);
    const sent: Array<Record<string, unknown>> = [];
    await page.route(/\/rest\/v1\/rpc\/staff_set_biz\b/, async (route) => {
      const p = route.request().postDataJSON().p_patch; sent.push(p);
      await route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ care_owner: 'aaaaaaaa-1111-4111-8111-111111111111', care_owner_name: 'Dana Default', ...p }) });
    });
    await page.evaluate(`S.staffOptions={...(S.staffOptions||{}),biz:{...((S.staffOptions||{}).biz||{}),care_owner:'aaaaaaaa-1111-4111-8111-111111111111',care_owner_name:'Dana Default'}};_BIZ=S.staffOptions.biz;_BIZ_FULL=true;S._crOwners=null;S._crOwnB=true;_crTabGo('set')`);
    const sel = page.locator('#cr-s-owner');
    await expect(sel).toHaveValue('aaaaaaaa-1111-4111-8111-111111111111');   // the saved owner, before the list is here
    await page.locator('#cr-s-low').fill('5');
    await page.locator('#tab-care .cr-set .btn-primary').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ care_low: 5, google_review_url: '', score_public: true }); // no care_owner: it was not touched
    await page.evaluate(`(async()=>{S._crOwnB=false;await _crOwnersLoad();})()`);
    await expect(sel.locator('option')).toHaveText(['No owner', 'Dana Default', 'Spec Staff']);
    await expect(sel).toHaveValue('aaaaaaaa-1111-4111-8111-111111111111');
    await sel.selectOption({ label: 'Spec Staff' });
    await page.locator('#tab-care .cr-set .btn-primary').click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).toMatchObject({ care_owner: '11111111-1111-4111-8111-111111111111', care_owner_name: 'Spec Staff' });
  });
});
test.describe('@staff:care a Care tick and the lists it touches', () => {
  // Full review 2026-12-25 (app-06#1, #2): an account without Care's edit right is answered the two stamps alone, and the
  // rail and the bell count a list newer than the one the Care section was opened on.
  test('a tick lays its answer over the case, and never puts the section\'s older list back over the rail\'s', async ({ page }) => {
    await bootCare(page);
    await page.route(/\/rest\/v1\/rpc\/staff_care_set\b/, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
      body: JSON.stringify({ id: 1, looked_after_at: '2099-05-05T17:00:00Z', promise_kept_at: null }) }));
    // the poll read two cases more than the section holds
    await page.evaluate(`_crRowsSet([{...S._cr[0],id:91,rider_name:'Later One'},{...S._cr[0],id:92,rider_name:'Later Two'},...S._cr])`);
    expect(await page.evaluate(`S._crN`)).toBe(4);
    await page.evaluate(`_crTick(1,'looked_after',true)`);
    const one = `(L=>{const x=L.find(y=>y.id===1);return[x.rider_name,x.status,x.score,x.looked_after_at];})`;
    expect(await page.evaluate(`${one}(S._cr)`)).toEqual(['Lina Late', 'new', 3, '2099-05-05T17:00:00Z']);
    expect(await page.evaluate(`${one}(S._crRows)`)).toEqual(['Lina Late', 'new', 3, '2099-05-05T17:00:00Z']);
    expect(await page.evaluate(`[S._crN,S._crRows.length,S._cr.length]`)).toEqual([4, 5, 3]);
    // a case saved in the section: the same, and a case opened there joins both lists
    await page.evaluate(`_crPut({...S._cr[0],status:'contacted'})`);
    expect(await page.evaluate(`[S._crN,S._crRows.length]`)).toEqual([3, 5]);
    await page.evaluate(`_crPut({...S._cr[0],id:93,status:'new'})`);
    expect(await page.evaluate(`[S._crN,S._crRows.length,S._cr.length]`)).toEqual([4, 6, 4]);
  });
});
test.describe('@staff:bookings Care on the roster', () => {
  test('a Petromin ride marks the low rater too, and the held booking says what is held', async ({ page }) => {
    await bootRoster(page, { kind: 'petromin' });
    expect(await mark(page)).toEqual({ v: 3, la: false });
    await expect(page.locator('#tab-queue .cr-held:visible').first()).toContainText('Held: Hybrid L');
  });

  test('the mark goes 90 days after the rating', async ({ page }) => {
    await bootRoster(page, { ratedAt: '2099-02-01T21:00:00Z' });
    expect(await mark(page)).toBeNull();
  });

  test('looked after before tonight takes the mark away; ticked tonight, the chip says Looked after', async ({ page }) => {
    await bootRoster(page, { marks: [{ id: 7, entry_id: PA, customer_id: 'cust-amal', score: 3, status: 'contacted', looked_after_at: '2099-05-01T10:00:00Z' }] });
    await page.evaluate(`S._crCAt=0;_crCount(true)`);
    await expect.poll(() => mark(page)).toBeNull();
  });

  test('ticked on tonight\'s own night', async ({ page }) => {
    await bootRoster(page, { marks: [{ id: 7, entry_id: PA, customer_id: 'cust-amal', score: 3, status: 'contacted', looked_after_at: `${DAY}T16:30:00Z`, promise: 'Hold a Road M' }] });
    await page.evaluate(`S._crCAt=0;_crCount(true)`);
    await expect.poll(() => mark(page)).toEqual({ v: 3, la: true });
    await expect(page.locator('#tab-queue .lr-mk.lr-ok:visible').first()).toContainText('Looked after');
  });

  test('the check-in drawer shows the promise with Done and Looked after, and any desk can tick them', async ({ page }) => {
    await bootRoster(page, { marks: [{ id: 7, entry_id: PA, customer_id: 'cust-amal', score: 3, status: 'contacted', promise: 'Hold a Road M' }] });
    await page.evaluate(`S._crCAt=0;_crCount(true)`);
    await expect.poll(() => mark(page)).toEqual({ v: 3, la: false });
    await page.waitForFunction(`typeof _crCiBox==='function'`);
    const calls: unknown[] = [];
    await page.route(/\/rest\/v1\/rpc\/staff_care_set\b/, async (route) => {
      calls.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: '{}' });
    });
    await page.evaluate(`showCheckinModal('${A}')`);
    const box = page.locator('#checkin-modal [role="dialog"] .cr-ci');
    await expect(box).toContainText('Hold a Road M');
    await expect(box.locator('.cr-tick')).toHaveText(['Promise kept', 'Looked after']);
    await box.locator('.cr-tick', { hasText: 'Looked after' }).locator('input').check();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toEqual({ p_id: 7, p_patch: { looked_after: true } });
  });

  test('the low line follows Settings\' care_low', async ({ page }) => {
    await bootRoster(page);
    expect(await mark(page)).toEqual({ v: 3, la: false });
    await page.evaluate(`S.staffOptions={...(S.staffOptions||{}),biz:{...((S.staffOptions||{}).biz||{}),care_low:2}};_BIZ=S.staffOptions.biz;_BIZ_FULL=true;S._crMkV=(S._crMkV|0)+1`);
    expect(await mark(page)).toBeNull();
  });
});
