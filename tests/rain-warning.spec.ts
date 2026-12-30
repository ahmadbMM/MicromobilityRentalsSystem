import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// The rain warning, on demand (the owner, 2026-12-27: "put a warning today in the website ... not to speed today in the
// circuit because of the rain ... on the website and on all booking cards"; 2026-12-28: "add a button on the website on
// all sessions to do this on demand on any session whenever this happens and make me choose the start time and date and
// end time and date"). Staff set it on a session in Sessions: bike_slots._rain = {f,u}, two moments. Between them a rider
// sees a band over every page, a block on the sign-in box and a block on that session's booking cards; before and
// after, nothing. What is drawn is a rider part (rain), fetched the first time a warning is on.
// Since 2026-12-30 (the owner's pick) Bookings says it once: the block stands on the ticket under the code and the time,
// and the band over the page is left out while a ticket on that page carries the block. Every other page keeps the band.
// Every time here is counted from now, so the file reads the same at any hour and on CI's UTC clock.

const H = 36e5;
const win = (f: number, u: number) => ({ f: new Date(Date.now() + f).toISOString(), u: new Date(Date.now() + u).toISOString() });
const slots = (rain?: { f: string; u: string }) => JSON.stringify({ _time: '21:00 - 23:00', _total: 20, ...(rain ? { _rain: rain } : {}) });
const night = (id: string, rain?: { f: string; u: string }, extra: Record<string, unknown> = {}) => ({
  id, day: 'Tuesday', session_date: id, capacity: 20, spots: 20, status: 'open', created_at: 1, bike_slots: slots(rain), ...extra,
});
const A = '2099-03-03', B = '2099-03-10';
const bk = (sid: string, n: number) => ({ id: 'q' + n + 'abcdefg', name: 'Spec Rider', customer_id: 'c1', session_id: sid, session_day: 'Tuesday', session_date: sid, queue_num: n, status: 'waiting', paid: false, price: 50, bike_type: 'Hybrid', created_at: 1 });
const TITLE = 'Rain warning: ride slowly today';
const BODY = 'The circuit is wet from the rain. Do not speed today. Stay on the road as much as possible and avoid the coloured areas: they hold a lot of water and may be slippery.';
const band = (page: Page) => page.locator('#rain-warn');
const blocks = (page: Page) => page.locator('#tab-myrides .ticket-card .rain-warn-tk');

// as: how Bookings is drawn - 'whole' every ticket whole, 'phone' the later ones folded into rows, 'wide' a computer's list and open ticket
async function rider(page: Page, sessions: Record<string, unknown>[], lang = 'en', as: 'whole' | 'phone' | 'wide' = 'whole') {
  if (as !== 'whole') await page.setViewportSize(as === 'wide' ? { width: 1440, height: 900 } : { width: 390, height: 844 });
  await page.addInitScript(([l, as]) => {
    localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1');
    const w = window as unknown as Record<string, unknown>; w.__noRateGate = true; if (as === 'whole') w.__mrAllWhole = true; if (as === 'wide') w.__mrOne = false;
  }, [lang, as]);
  await stubSupabase(page, { bikes: [], sessions, queue_entries: [bk(A, 41), bk(B, 42)], 'rpc:community_member': true });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`goCustomer('myrides')`);
  await expect(page.locator('#tab-myrides .page-title')).toBeVisible();
  await expect(page.locator('#tab-myrides .ticket-card')).toHaveCount(as === 'wide' ? 3 : 2); // the two in the list, and on a computer the open one beside it
}

test.describe('@customer:bookings the rain warning a rider sees', () => {
  test('while a session\'s warning is on: a block on that session\'s booking card alone, under its code and time, and the band on every other page', async ({ page }) => {
    await rider(page, [night(A, win(-H, H)), night(B)]);
    await expect(blocks(page)).toHaveCount(1);
    await expect(blocks(page)).toHaveAttribute('data-rain', A);
    await expect(blocks(page)).toHaveAttribute('role', 'note');
    await expect(blocks(page).locator('.rain-warn-t')).toHaveText(TITLE);
    await expect(blocks(page).locator('.rain-warn-b')).toHaveText(BODY);
    await expect(blocks(page).locator('svg')).toHaveCount(1); // a drawn triangle, never an emoji
    // under the date and place lines, never the first thing on the ticket
    expect(await blocks(page).evaluate((el) => [el.previousElementSibling && el.previousElementSibling.classList.contains('tk-when'), el.parentElement!.firstElementChild === el])).toEqual([true, false]);
    // said once here: the band over the page is left out while the ticket carries the block
    await expect(band(page)).toBeHidden();
    // the band stands on the other rider pages
    await page.evaluate(`setCustTab('account')`);
    await expect(band(page)).toBeVisible();
    await expect(band(page)).toHaveAttribute('role', 'status');
    await expect(band(page).locator('.rain-warn-t')).toHaveText(TITLE);
    await expect(band(page).locator('.rain-warn-b')).toHaveText(BODY);
    await expect(band(page).locator('svg')).toHaveCount(1);
    await page.evaluate(`custHome()`);
    await expect(band(page)).toBeVisible();
    // and back on Bookings it steps aside again
    await page.evaluate(`setCustTab('myrides')`);
    await expect(blocks(page)).toHaveCount(1);
    await expect(band(page)).toBeHidden();
  });

  test('Bookings keeps the band while no ticket on it carries the block: the warning is on a session this rider has not booked', async ({ page }) => {
    const C = '2099-03-17';
    await rider(page, [night(A), night(B), night(C, win(-H, H))]);
    await expect(blocks(page)).toHaveCount(0);
    await expect(band(page)).toBeVisible();
    await expect(band(page).locator('.rain-warn-t')).toHaveText(TITLE);
  });

  // The page's own timer (20 seconds) would put these right in the end: each is asked in the same moment as the tap.
  const now = (page: Page) => page.evaluate(`({ band: !document.getElementById('rain-warn').hidden, blocks: document.querySelectorAll('#tab-myrides .rain-warn-tk').length })`);
  test('a computer: another booking picked in the list brings the band at once, and the wet one picked again takes it away', async ({ page }) => {
    await rider(page, [night(A, win(-H, H)), night(B)], 'en', 'wide');
    await expect(blocks(page)).toHaveCount(1);
    await expect(band(page)).toBeHidden();
    const pick = (i: number) => page.evaluate(`document.querySelectorAll('#tab-myrides .mr-up-strip')[${i}].click()`);
    await pick(1);
    expect(await now(page)).toEqual({ band: true, blocks: 0 });
    await pick(0);
    expect(await now(page)).toEqual({ band: false, blocks: 1 });
  });

  test('a phone: a folded booking opened in its place and put back leaves the band where it was', async ({ page }) => {
    await rider(page, [night(A), night(B, win(-H, H))], 'en', 'phone');
    await expect(band(page)).toBeVisible(); // the warning is on the folded one
    await expect(blocks(page)).toHaveCount(0);
    await page.locator('#tab-myrides .mr-up-strip').click();
    await expect(blocks(page)).toHaveCount(1);
    await page.evaluate(`_rainSync()`); // what the timer asks
    expect(await now(page)).toEqual({ band: true, blocks: 1 });
    await page.locator('#tab-myrides .wl-open .wl-head').click();
    await expect(blocks(page)).toHaveCount(0);
    expect(await now(page)).toEqual({ band: true, blocks: 0 });
  });

  for (const [name, sessions] of [
    ['one still ahead', () => [night(A, win(H, 2 * H)), night(B)]],
    ['one that is over', () => [night(A, win(-2 * H, -H)), night(B)]],
    ['one on a cancelled session', () => [night(A, win(-H, H), { cancelled_at: new Date().toISOString() }), night(B)]],
    ['an end written before its start', () => [night(A, win(H, -H)), night(B)]],
    ['words that are not two moments', () => [night(A, { f: 'soon', u: 'later' }), night(B)]],
    ['no warning at all', () => [night(A), night(B)]],
  ] as [string, () => Record<string, unknown>[]][]) {
    test(`nothing is drawn for ${name}`, async ({ page }) => {
      await rider(page, sessions());
      await expect(band(page)).toBeHidden();
      await expect(page.locator('.rain-warn-tk')).toHaveCount(0);
    });
  }

  test('it comes and goes by the clock on an open page, and the cards follow', async ({ page }) => {
    await rider(page, [night(A, win(H, 2 * H)), night(B)]);
    await expect(band(page)).toBeHidden();
    // the start arrives (the page asks every 20 seconds; here it is asked at once)
    const set = (f: number, u: number) => page.evaluate(`(()=>{const s=S.sessions.find(x=>x.id==='${A}');s.bike_slots=JSON.stringify({...JSON.parse(s.bike_slots),_rain:${JSON.stringify(win(f, u))}});_rainSync();})()`);
    await set(-H, H);
    await expect(blocks(page)).toHaveCount(1);
    await expect(band(page)).toBeHidden(); // the ticket says it
    await page.evaluate(`setCustTab('account')`);
    await expect(band(page)).toBeVisible();
    // and the end
    await set(-2 * H, -H);
    await expect(band(page)).toBeHidden();
    await expect(page.locator('.rain-warn-tk')).toHaveCount(0);
    await page.evaluate(`setCustTab('myrides')`);
    await expect(band(page)).toBeHidden();
    await expect(page.locator('.rain-warn-tk')).toHaveCount(0);
  });

  test('two sessions with a warning on: each card carries its own block, and the band is one', async ({ page }) => {
    await rider(page, [night(A, win(-H, H)), night(B, win(-H, 3 * H))]);
    await expect(band(page)).toHaveCount(1);
    await expect(blocks(page)).toHaveCount(2);
    await expect(band(page)).toBeHidden();
    // the first one ends: its block goes, the other ticket still says it, so the band stays out
    await page.evaluate(`(()=>{const s=S.sessions.find(x=>x.id==='${A}');s.bike_slots=JSON.stringify({...JSON.parse(s.bike_slots),_rain:${JSON.stringify(win(-2 * H, -H))}});_rainSync();})()`);
    await expect(blocks(page)).toHaveCount(1);
    await expect(blocks(page)).toHaveAttribute('data-rain', B);
    await expect(band(page)).toBeHidden();
  });

  test('Arabic: the words speak to women and men alike, from the right', async ({ page }) => {
    await rider(page, [night(A, win(-H, H)), night(B)], 'ar');
    await expect(blocks(page).locator('.rain-warn-t')).toHaveText('تنبيه أمطار: يُرجى تخفيف السرعة اليوم');
    await expect(blocks(page).locator('.rain-warn-b')).toContainText('يُرجى عدم الإسراع اليوم');
    await page.evaluate(`setCustTab('account')`);
    await expect(band(page).locator('.rain-warn-t')).toHaveText('تنبيه أمطار: يُرجى تخفيف السرعة اليوم');
    await expect(band(page).locator('.rain-warn-b')).toContainText('يُرجى عدم الإسراع اليوم');
    expect(await band(page).evaluate((el) => getComputedStyle(el).direction)).toBe('rtl');
  });

  test('a change of language is followed by the band and the card, though its words arrive a moment later', async ({ page }) => {
    await rider(page, [night(A, win(-H, H)), night(B)]);
    await expect(blocks(page).locator('.rain-warn-t')).toHaveText(TITLE);
    await page.evaluate(`setLang('ar')`); // the Arabic pack is fetched now: the page draws in English first, then again
    await expect(blocks(page).locator('.rain-warn-t')).toHaveText('تنبيه أمطار: يُرجى تخفيف السرعة اليوم');
    await expect(blocks(page)).toHaveCount(1);
    await expect(band(page)).toBeHidden();
    await page.evaluate(`setCustTab('account')`);
    await expect(band(page).locator('.rain-warn-t')).toHaveText('تنبيه أمطار: يُرجى تخفيف السرعة اليوم');
  });

  test('a visitor who has not signed in reads it on the sign-in box', async ({ page }) => {
    await page.addInitScript(() => { localStorage.setItem('cq_lang', 'en'); localStorage.setItem('cq_lang_pick', '1'); });
    await stubSupabase(page, { bikes: [], sessions: [night(A, win(-H, H))], queue_entries: [] });
    await page.goto('/');
    await waitForSb(page);
    const box = page.locator('#auth-modal .auth-box');
    await expect(box).toBeVisible();
    await expect(box.locator('.rain-warn-tk')).toHaveCount(1);
    await expect(box.locator('.rain-warn-tk')).toBeVisible();
    await expect(box.locator('.rain-warn-tk .rain-warn-t')).toHaveText(TITLE);
    // the box drawn again (Create account) still carries it, once
    await page.evaluate(`typeof setAuthMode==='function'?setAuthMode('signup'):null`);
    await expect(page.locator('#auth-modal .auth-box .rain-warn-tk')).toHaveCount(1);
  });

  test('the part is fetched only when a warning is on', async ({ page }) => {
    await page.addInitScript(() => { (window as unknown as { __riderPartsNow?: boolean }).__riderPartsNow = false; });
    const asked: string[] = [];
    page.on('request', (r) => { const p = new URL(r.url()).pathname; if (p.startsWith('/rider-parts/')) asked.push(p); });
    await page.addInitScript(() => { localStorage.setItem('cq_lang', 'en'); localStorage.setItem('cq_lang_pick', '1'); (window as unknown as Record<string, unknown>).__noRateGate = true; });
    await stubSupabase(page, { bikes: [], sessions: [night(A), night(B)], queue_entries: [bk(A, 41)], 'rpc:community_member': true });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`goCustomer('myrides')`);
    await expect(page.locator('#tab-myrides .ticket-card')).toHaveCount(1);
    expect(asked).not.toContain('/rider-parts/rain.js'); // a day without rain: not fetched
    await page.evaluate(`(()=>{const s=S.sessions.find(x=>x.id==='${A}');s.bike_slots=JSON.stringify({...JSON.parse(s.bike_slots),_rain:${JSON.stringify(win(-H, H))}});_rainSync();})()`);
    await expect(blocks(page)).toHaveCount(1);
    await expect(band(page)).toBeHidden(); // Bookings: the ticket says it
    expect(asked.filter((p) => p === '/rider-parts/rain.js')).toHaveLength(1);
    await page.evaluate(`setCustTab('account')`);
    await expect(band(page)).toBeVisible();
  });
});

test.describe('@staff:sessions the rain warning staff set on a session', () => {
  /** The sessions table as a server would keep it: reads honour id=eq / id=in, a PATCH is laid over its row. */
  async function staff(page: Page, sessions: Record<string, unknown>[], failWrite?: Parameters<typeof stubSupabase>[2]) {
    const rows = sessions.map((s) => ({ ...s }));
    await stubSupabase(page, { sessions: rows, queue_entries: [], bikes: [] }, failWrite);
    await unlockStaff(page);
    const patches: { id: string; body: Record<string, unknown> }[] = [];
    await page.route(/\/rest\/v1\/sessions(\?|$)/, async (route) => {
      const req = route.request(), q = new URL(req.url()).searchParams.get('id') || '';
      const ids = q.startsWith('eq.') ? [q.slice(3)] : q.startsWith('in.') ? q.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')) : null;
      const hit = rows.filter((r) => !ids || ids.includes(String(r.id)));
      if (req.method() === 'GET') return route.fulfill({ json: hit, headers: { 'access-control-allow-origin': '*', 'content-range': `0-${hit.length}/${hit.length}` } });
      if (req.method() === 'PATCH' && !failWrite) {
        const body = req.postDataJSON() as Record<string, unknown>;
        hit.forEach((r) => Object.assign(r, body));
        patches.push({ id: ids ? ids.join(',') : '', body });
        return route.fulfill({ json: hit, headers: { 'access-control-allow-origin': '*' } });
      }
      return route.fallback();
    });
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('allSessions().length>0');
    return patches;
  }
  const detail = (page: Page, id: string) => page.evaluate(`document.querySelectorAll('.row-sheet-bg').forEach(x=>x.remove());setStaffTab('sessions');selectSessionDetail('${id}')`);
  const dlg = (page: Page) => page.locator('#confirm-modal .n6r-dlg');
  const btn = (page: Page) => page.locator('.sess-detail-actions, .ss-links').getByRole('button', { name: 'Rain warning', exact: true });
  const fill = async (page: Page, v: [string, string, string, string]) => { for (const [i, id] of ['rnw-fd', 'rnw-ft', 'rnw-ud', 'rnw-ut'].entries()) await dlg(page).locator('#' + id).fill(v[i]); };
  const sent = (p: { body: Record<string, unknown> }) => JSON.parse(String(p.body.bike_slots)) as Record<string, unknown>;

  test('the button is on the session in sight, and its pop-up asks for a start and an end, date and time', async ({ page }) => {
    const patches = await staff(page, [night(A), night(B)]);
    await detail(page, A);
    await expect(btn(page)).toBeVisible(); // not behind More
    await btn(page).click();
    await expect(dlg(page)).toBeVisible();
    await expect(dlg(page).locator('.modal-title')).toContainText('Rain warning');
    await expect(dlg(page).locator('.rain-warn .rain-warn-t')).toHaveText(TITLE); // the words riders will read
    for (const l of ['Start date', 'Start time', 'End date', 'End time']) await expect(dlg(page).getByLabel(l, { exact: true })).toBeVisible();
    // it opens on now, to the session's own end (21:00 - 23:00 on its date)
    const today = new Date(Date.now() + 3 * H).toISOString().slice(0, 10);
    await expect(dlg(page).locator('#rnw-fd')).toHaveValue(today);
    await expect(dlg(page).locator('#rnw-ud')).toHaveValue(A);
    await expect(dlg(page).locator('#rnw-ut')).toHaveValue('23:00');
    await fill(page, [A, '18:30', A, '23:15']);
    await dlg(page).getByRole('button', { name: 'Show warning', exact: true }).click();
    await expect(dlg(page)).toHaveCount(0);
    await expect.poll(() => patches.length).toBe(1);
    expect(patches[0].id).toBe(A);
    expect(Object.keys(patches[0].body)).toEqual(['bike_slots']); // nothing else of the session is written
    // Riyadh time in the fields, moments in the row; the session's own slots are kept
    expect(sent(patches[0])).toEqual({ _time: '21:00 - 23:00', _total: 20, _rain: { f: '2099-03-03T15:30:00.000Z', u: '2099-03-03T20:15:00.000Z' } });
    await expect(page.locator('#err-bar-el')).toHaveCount(0);
    // the session says it, and so does its row in the list
    await expect(page.locator('.sess-detail-pane .rnw-line')).toContainText('Rain warning:');
    await expect(page.locator('.sess-detail-pane .rnw-line .n6r-flag')).toHaveText('Scheduled');
    await expect(page.locator('.sess-list-pane .ssx-rain')).toHaveCount(1);
    // Undo takes it off again
    await page.locator('#topbar-right .undo-btn').click();
    await expect.poll(() => patches.length).toBe(2);
    expect(sent(patches[1])).toEqual({ _time: '21:00 - 23:00', _total: 20 });
    await expect(page.locator('.sess-detail-pane .rnw-line')).toHaveCount(0);
  });

  test('one that is on says On now, opens on its own times, and Turn off takes it away', async ({ page }) => {
    const w = win(-H, 2 * H);
    const patches = await staff(page, [night(A, w), night(B)]);
    await detail(page, A);
    await expect(page.locator('.sess-detail-pane .rnw-line .n6r-flag')).toHaveText('On now');
    await btn(page).click();
    const loc = (iso: string) => new Date(Date.parse(iso) + 3 * H).toISOString().slice(0, 16).split('T');
    await expect(dlg(page).locator('#rnw-fd')).toHaveValue(loc(w.f)[0]);
    await expect(dlg(page).locator('#rnw-ft')).toHaveValue(loc(w.f)[1]);
    await expect(dlg(page).locator('#rnw-ud')).toHaveValue(loc(w.u)[0]);
    await expect(dlg(page).locator('#rnw-ut')).toHaveValue(loc(w.u)[1]);
    await dlg(page).getByRole('button', { name: 'Turn off', exact: true }).click();
    await expect(dlg(page)).toHaveCount(0);
    await expect.poll(() => patches.length).toBe(1);
    expect(sent(patches[0])).toEqual({ _time: '21:00 - 23:00', _total: 20 });
    await expect(page.locator('.sess-detail-pane .rnw-line')).toHaveCount(0);
    // and from the session's own line, without the pop-up
    await page.locator('#topbar-right .undo-btn').click();
    await expect.poll(() => patches.length).toBe(2);
    expect(sent(patches[1])._rain).toEqual(w);
    await page.locator('.sess-detail-pane .rnw-line').getByRole('button', { name: 'Turn off', exact: true }).click();
    await expect.poll(() => patches.length).toBe(3);
    expect('_rain' in sent(patches[2])).toBe(false);
  });

  test('an end that is not after the start, a missing time and an end already gone are refused, and nothing is written', async ({ page }) => {
    const patches = await staff(page, [night(A)]);
    await detail(page, A);
    await btn(page).click();
    const go = () => dlg(page).getByRole('button', { name: 'Show warning', exact: true }).click();
    const said = page.locator('.act-err, .toast.error'); // on a staff screen the refusal is written beside the tapped button
    await fill(page, [A, '20:00', A, '19:00']);
    await go();
    await expect(said.first()).toContainText('The end must be after the start.');
    await dlg(page).locator('#rnw-ut').evaluate((el) => { (el as HTMLInputElement).value = ''; }); // the end time left empty
    await go();
    await expect(said.first()).toContainText('Choose the start and the end, date and time.');
    await fill(page, ['2020-01-01', '10:00', '2020-01-01', '12:00']);
    await go();
    await expect(said.first()).toContainText('That end has already passed.');
    await expect(dlg(page)).toBeVisible();
    expect(patches).toHaveLength(0);
  });

  test('several sessions at once from the bulk bar', async ({ page }) => {
    const patches = await staff(page, [night(A), night(B)]);
    await page.evaluate(`S.sessView='table';setStaffTab('sessions');S.sessRange='all';S.sessSel=['${A}','${B}'];renderSessions()`);
    await page.locator('#tab-sessions .ss-bulk').getByRole('button', { name: 'Rain warning', exact: true }).click();
    await expect(dlg(page).locator('.modal-title')).toContainText('2 selected');
    await fill(page, [A, '18:00', A, '23:00']);
    await dlg(page).getByRole('button', { name: 'Show warning', exact: true }).click();
    await expect.poll(() => patches.length).toBe(2);
    expect(patches.map((p) => p.id).sort()).toEqual([A, B]);
    for (const p of patches) expect(sent(p)._rain).toEqual({ f: '2099-03-03T15:00:00.000Z', u: '2099-03-03T20:00:00.000Z' });
  });

  test('a write the database refuses is said, and the pop-up stays', async ({ page }) => {
    await staff(page, [night(A)], { table: 'sessions', methods: ['PATCH'] });
    await detail(page, A);
    await btn(page).click();
    await fill(page, [A, '18:00', A, '23:00']);
    await dlg(page).getByRole('button', { name: 'Show warning', exact: true }).click();
    await expect(page.locator('#err-bar-el, #err-note').first()).toBeVisible();
    await expect(dlg(page)).toBeVisible();
    await expect(page.locator('.sess-detail-pane .rnw-line')).toHaveCount(0);
  });

  test('the session editor, which writes bike_slots whole, carries the warning through a save', async ({ page }) => {
    const w = win(-H, 2 * H);
    const patches = await staff(page, [night(A, w)]);
    await detail(page, A);
    await page.evaluate(`startEditSession('${A}')`);
    await page.evaluate(`saveSessionEdit()`);
    await expect.poll(() => patches.filter((p) => 'bike_slots' in p.body).length).toBeGreaterThan(0);
    expect(sent(patches.filter((p) => 'bike_slots' in p.body)[0])._rain).toEqual(w);
  });

  test('staff who may not edit Sessions read it and have no button', async ({ page }) => {
    await staff(page, [night(A, win(-H, H))]);
    await page.evaluate(`S._myEdit=['queue']`);
    await detail(page, A);
    await expect(page.locator('.sess-detail-pane .rnw-line')).toContainText('On now'); // they still read it
    await expect(btn(page)).toHaveCount(0);
    await expect(page.locator('.sess-detail-pane .rnw-line button')).toHaveCount(0);
  });
});
