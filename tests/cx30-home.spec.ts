import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// Home, the pop-up queue, the Account dot and the Bookings heading (the owner's picks of 30 December 2026):
//   24 the race card folds to a row once opened      42 the extras wait their turn, never on a ride day, one a visit
//   43 a dot on Account while an update is unread    50 Bookings says the count once
//   66 the next booking's two times side by side     77 the countdown (seconds back since 2026-12-31)
// Invented names; the clock is fixed, so the days and hours below never move.

const NOW = Date.parse('2026-12-11T15:30:00Z'); // Friday 11 December 2026, 18:30 in Riyadh
const TODAY = '2026-12-11', SAT = '2026-12-12', TUE = '2026-12-15', OLD = '2026-12-05';
const RACE = '2027-04-23T00:00:00+03:00'; // 132 days and 5 hours ahead
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const J = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
type Row = Record<string, unknown>;
const base = (id: string, o: Row = {}): Row => ({ id, session_date: id.slice(0, 10), day: DOW[new Date(id.slice(0, 10) + 'T12:00:00Z').getUTCDay()], status: 'open', capacity: 40, spots: 40, created_at: 1, ...o });
const jcc = (d: string, o: Row = {}) => base(d, { location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 40 }), ...o });
const com = (id: string, k: string, tm: string, o: Row = {}) => base(id, { event_kind: 'community', ride_kind: k, needs_approval: false, bike_slots: JSON.stringify({ _time: tm }), ...o });
const bk = (o: Row = {}): Row => ({ id: 'q1', customer_id: 'c1', session_id: SAT + '-sat', session_date: SAT, status: 'waiting', queue_num: 12, name: 'Lina Haddad', type_preference: 'Road', height: 168, price: 0, created_at: 5, waiver_version: 'x', ...o });
const past = (o: Row = {}) => bk({ id: 'o1', session_id: OLD, session_date: OLD, status: 'done', paid: true, price: 57.5, rating_bike: 9, rating_exp: 9, rating_detail: { got_booked: true }, ...o });
const SESS = [com(SAT + '-sat', 'saturday', '06:00 - 06:30'), jcc(TODAY), jcc(TUE), jcc(OLD, { status: 'closed' })];
const absent = (fn: string) => ({ __rpcError: { status: 404, code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache` } });

type Opt = { lang?: string; rows?: Row[]; sessions?: Row[]; at?: string; unread?: unknown; mem?: boolean; id?: string; survey?: Row | null; merch?: boolean; fx?: Row; store?: Record<string, string>; hold?: Hold };
/** A read (or a file) that answers only when the test lets it: `go()`; body undefined refuses it. */
type Hold = { url: RegExp; body?: unknown; gate: Promise<void>; go: () => void };
const hold = (url: RegExp, body?: unknown): Hold => { let go = () => {}; const gate = new Promise<void>((x) => { go = x; }); return { url, body, gate, go }; };
async function rider(page: Page, o: Opt = {}) {
  await page.clock.setFixedTime(NOW);
  const rows = o.rows || [bk()];
  await stubSupabase(page, { sessions: o.sessions || SESS, bikes: [], site_content: [{ key: 't100.countdown', value: true }, { key: 't100.at', value: o.at || RACE }], queue_entries: rows, 'rpc:my_bookings': rows,
    'rpc:community_member': o.mem !== false, 'rpc:customer_updates_unread': o.unread === undefined ? { ok: true, n: 0, comm: 0 } : o.unread, ...(o.fx || {}) });
  if (o.survey !== undefined) {
    await page.route(/\/rest\/v1\/rpc\/(survey_public|customer_survey_mine|customer_survey_mark)\b/, (route) => {
      const fn = /rpc\/(\w+)/.exec(route.request().url())![1];
      const s = o.survey;
      return route.fulfill({ status: 200, headers: J, body: JSON.stringify(fn === 'survey_public' ? s : fn === 'customer_survey_mark' ? { ok: true } : s ? { ok: true, id: s.id, state: 'new', eligible: true, version: 'other', allow_edit: false, closed: false, pop_n: 0, pop_at: null } : { ok: true, id: null }) });
    });
  }
  if (o.merch) await page.route(/\/rest\/v1\/rpc\/merch_public\b/, (route) => route.fulfill({ status: 200, headers: J, body: JSON.stringify({ open: true, ktri_open: false, ktri_until: '2026-12-04', vat_no: null, cr_no: null, size_chart: null,
    items: [{ id: 'tee', name: 'T-shirt', name_ar: 'تي شيرت', price_full: 165, price_member: 132, sizes: { black: { M: true } } }] }) }));
  if (o.hold) {
    const h = o.hold;
    await page.route(h.url, async (route) => { await h.gate; return h.body === undefined ? route.abort() : route.fulfill({ status: 200, headers: J, body: JSON.stringify(h.body) }); });
  }
  if (o.lang) await page.addInitScript((l) => { try { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); } catch { /* storage off */ } }, o.lang);
  if (o.store) await page.addInitScript((kv) => { try { for (const k of Object.keys(kv)) if (localStorage.getItem('__set_' + k) === null) { localStorage.setItem(k, kv[k]); localStorage.setItem('__set_' + k, '1'); } } catch { /* storage off */ } }, o.store);
  await loginCustomer(page, { id: o.id || 'c1', name: 'Lina Haddad', gender: 'female', birth_date: '1995-05-05', nationality: 'SA', height: 168, session_token: 'tok' });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`S._qMine===${JSON.stringify(o.id || 'c1')}&&_t1LandOn()&&!!document.querySelector('#land-events .t1-land')`);
}
const SURVEY = (o: Row = {}): Row => ({ id: 7, title: { en: 'Rider survey 2026', ar: 'استبيان الراكبين 2026' }, card: null, pop: null, est_min: null, est_member: 5, est_other: 1, n_member: 12, n_other: 2,
  closes_at: null, audience: 'all', split: true, popup: true, pop_again_days: 0, pop_when: 'home', signed_out: true, card_after: false, accent: null, ...o });
const cells = (page: Page) => page.evaluate(`[...document.querySelectorAll('#land-events .t1-cd .t1-cd-c')].map(c=>[c.querySelector('b').textContent,c.querySelector('span').textContent])`);
const dots = (page: Page) => page.evaluate(`['#customer-tab-nav [data-ctab="account"]','#bnav-account','#topbar-right .cust-topbar-link'].map(q=>{const b=document.querySelector(q);return !!b&&b.classList.contains('has-dot')})`);
const up = (page: Page) => page.evaluate(`[!!document.querySelector('#svy-pop .svy-pop'),!!document.querySelector('#mch-pop .mch-pop')]`) as Promise<boolean[]>;
const put = (n: string, order: number) => `_popq('${n}',${order},()=>true,()=>{(window.__o=window.__o||[]).push('${n}');confirmDialog({title:'${n}',body:'x',confirmLabel:'OK',onConfirm:()=>{}});})`;
const seen = (page: Page) => page.evaluate(`window.__o||[]`);
/** The queue has looked at everything that was asked of it and holds nothing more (an extra that may not open is taken out). */
const drained = (page: Page) => page.waitForFunction(`_POPQ.length===0&&!_popqBusy`, undefined, { timeout: 8000 });
/** The ride of today is over: its row is done, on the server and in the page, as after close-out. */
const rideOver = (page: Page, row: Row) => { row.status = 'done'; return page.evaluate(`(()=>{getQueue().forEach(e=>{if(e.id==='t1')e.status='done';});renderLandingAvail();})()`); };

test.use({ timezoneId: 'Asia/Riyadh' }); // elsewhere the hours name their zone

test.describe('@customer:home the T100 countdown with minutes and seconds (the user, 2026-12-31)', () => {
  test('days, hours, minutes and seconds, moving with the second', async ({ page }) => {
    await rider(page);
    expect(await cells(page)).toEqual([['132', 'Days'], ['05', 'Hours'], ['30', 'Minutes'], ['00', 'Seconds']]);
    await expect(page.locator('#land-events .t1-cd')).toHaveAttribute('role', 'timer');
    await page.clock.setFixedTime(NOW + 1e3);
    await expect.poll(() => cells(page)).toEqual([['132', 'Days'], ['05', 'Hours'], ['29', 'Minutes'], ['59', 'Seconds']]); // by its own interval
  });

  test('the last day keeps the four, then says the race weekend is here', async ({ page }) => {
    await rider(page, { at: '2026-12-11T23:45:00+03:00' });
    expect(await cells(page)).toEqual([['00', 'Days'], ['05', 'Hours'], ['15', 'Minutes'], ['00', 'Seconds']]);
    await page.clock.setFixedTime(NOW + 6 * 3600e3);
    await page.evaluate(`_t1Tick()`);
    await expect(page.locator('#land-events .t1-cd-now')).toHaveText('Race weekend is here');
  });

  test('Arabic: four cells, days first', async ({ page }) => {
    await rider(page, { lang: 'ar' });
    expect(await cells(page)).toEqual([['132', 'يوم'], ['05', 'ساعة'], ['30', 'دقيقة'], ['00', 'ثانية']]);
  });
});

test.describe('@customer:home the race card folds to a row once opened (24)', () => {
  const row = (page: Page) => page.locator('#land-events .t1-land .t1-row');
  const whole = (page: Page) => page.locator('#land-events .t1-land .t1-hero:not(.t1-row) .t1-cd');

  test('whole until it has been opened; the same visit keeps it; the next time Home opens it is one row that opens the same pop-up', async ({ page }) => {
    await rider(page);
    await expect(whole(page)).toBeVisible();
    await expect(row(page)).toHaveCount(0);
    await page.locator('#t1-hero').click();
    await expect(page.locator('#confirm-modal .t1-info')).toBeVisible();
    expect(await page.evaluate(`localStorage.getItem('mm_t1op_c1')`)).toBe('0'); // read while registration said "opens soon"
    await page.evaluate(`closeConfirm();renderLandingAvail()`);
    await expect(whole(page)).toBeVisible(); // never under the rider's eyes
    await page.evaluate(`setCustTab('myrides');custHome()`);
    await expect(row(page)).toBeVisible();
    await expect(whole(page)).toHaveCount(0);
    await expect(row(page).locator('.t1-hero-h')).toHaveText('Saudi Arabia T100');
    await expect(row(page).locator('.t1-row-d')).toHaveText('23-24 April 2027');
    await expect(row(page).locator('.t1-row-n')).toHaveText(['132Days', '05Hours', '30Minutes', '00Seconds']); // the whole countdown (the user, 2026-12-31)
    expect((await row(page).boundingBox())!.height).toBeLessThanOrEqual(page.viewportSize()!.width > 640 ? 80 : 116); // the numbers on a line of their own on a phone
    await page.clock.setFixedTime(NOW + 1e3);
    await expect(row(page).locator('.t1-row-n')).toHaveText(['132Days', '05Hours', '29Minutes', '59Seconds']);
    expect((await row(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await row(page).click();
    await expect(page.locator('#confirm-modal .t1-info')).toBeVisible();
    await page.evaluate(`_t1Tick()`); // the second passes with the pop-up open
    await expect(row(page)).toHaveCount(1);
    await expect(whole(page)).toHaveCount(0);
    await page.evaluate(`closeConfirm();renderLandingAvail()`); // a row that was tapped stays a row
    await expect(row(page)).toBeVisible();
    await expect(whole(page)).toHaveCount(0);
  });

  test('a new visit starts folded; registration opening brings the whole card back once; the last two weeks too', async ({ page }) => {
    await rider(page, { store: { mm_t1op_c1: '0' } });
    await expect(row(page)).toBeVisible();
    await page.evaluate(`S._t1On=true;renderLandingAvail()`); // staff opened registration since: the card's button is news
    await expect(whole(page)).toBeVisible();
    await page.evaluate(`localStorage.setItem('mm_t1op_c1','1');renderLandingAvail()`); // read again with registration open
    await expect(row(page)).toBeVisible();
    await page.clock.setFixedTime(Date.parse(RACE) - 13 * 864e5);
    await page.evaluate(`renderLandingAvail()`);
    await expect(whole(page)).toBeVisible();
  });

  test('another account on the same phone, and a registered rider, see the whole card', async ({ page }) => {
    await rider(page, { id: 'c2', rows: [], store: { mm_t1op_c1: '1' } });
    await expect(whole(page)).toBeVisible();
    await expect(row(page)).toHaveCount(0);
    await page.evaluate(`(()=>{localStorage.setItem('mm_t1op_c2','1');renderLandingAvail();})()`);
    await expect(row(page)).toBeVisible();
    await page.evaluate(`(()=>{window._t1Mine=()=>({id:'r1'});renderLandingAvail();})()`);
    await expect(page.locator('#land-events .t1-land .t1-mine')).toBeVisible();
    await expect(row(page)).toHaveCount(0);
  });

  for (const lang of ['en', 'fr', 'de', 'ru', 'es', 'pt', 'tl', 'bn', 'ur']) test(`320 px: the row's four numbers and words stay apart and inside the card (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await rider(page, { lang, store: { mm_t1op_c1: '1' } });
    await expect(row(page)).toBeVisible();
    await page.evaluate(`document.fonts.ready`);
    expect(await page.evaluate(`(()=>{const c=document.querySelector('.t1-row').getBoundingClientRect(),w=[...document.querySelectorAll('.t1-row-n')].map(e=>{const r=document.createRange();r.selectNodeContents(e);return r.getBoundingClientRect();}).sort((a,b)=>a.left-b.left);return w.length===4&&w[0].left>=c.left+8&&w[3].right<=c.right-8&&w.every((x,i)=>!i||x.left-w[i-1].right>=3);})()`)).toBe(true);
  });

  test('Arabic and 320 px: the row keeps its things inside the card', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await rider(page, { lang: 'ar', store: { mm_t1op_c1: '1' } });
    await expect(row(page).locator('.t1-row-d')).toHaveText('23-24 أبريل 2027');
    await expect(row(page).locator('.t1-row-n')).toHaveText(['132يوم', '05ساعة', '30دقيقة', '00ثانية']);
    expect(await page.evaluate(`(()=>{const r=document.querySelector('.t1-row'),b=r.getBoundingClientRect();return [...r.querySelectorAll('.t1-hero-h,.t1-row-d,.t1-row-n,.cu-ic')].every(e=>{const x=e.getBoundingClientRect();return x.left>=b.left&&x.right<=b.right+.5;})&&document.documentElement.scrollWidth<=window.innerWidth;})()`)).toBe(true);
  });
});

test.describe('@customer:home the next booking: two times side by side, the number in a chip (66)', () => {
  const card = (page: Page) => page.locator('#land-events .land-today');
  const two = (page: Page) => page.evaluate(`[...document.querySelectorAll('.land-today .land-today-c')].map(c=>[c.querySelector('.land-today-l').textContent,c.querySelector('b').textContent])`);

  test('a ride that gathers: Gathering and Start each over its hour, never broken; the number on the day\'s line', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await rider(page);
    expect(await two(page)).toEqual([['Gathering', '6 AM'], ['Start', '6:30 AM']]);
    await expect(card(page).locator('.land-today-top .land-today-k')).toHaveText('Tomorrow');
    await expect(card(page).locator('.land-today-top .land-today-n')).toHaveText('#12');
    const g = await page.evaluate(`(()=>{const q=s=>document.querySelector('.land-today '+s).getBoundingClientRect(),c=[...document.querySelectorAll('.land-today .land-today-c b')].map(e=>e.getBoundingClientRect()),k=q('.land-today-k'),n=q('.land-today-n');
      return{oneLine:c.every(r=>r.height<34),side:Math.abs(c[0].top-c[1].top)<1&&c[1].left>c[0].right,chipOnLine:n.top<k.bottom&&n.bottom>k.top&&n.left>k.right,size:getComputedStyle(document.querySelector('.land-today .land-today-c b')).fontSize,label:getComputedStyle(document.querySelector('.land-today .land-today-l')).fontSize};})()`);
    expect(g).toEqual({ oneLine: true, side: true, chipOnLine: true, size: '20px', label: '12px' });
  });

  // The user, 2026-12-31: "why doesn't it say saturday social ride anywhere". The card's first line is the ride's name.
  test('the card says which ride it is, over the day and the number, inside the card at every width', async ({ page }) => {
    for (const w of [320, 390, 1280]) {
      await page.setViewportSize({ width: w, height: 844 });
      await rider(page);
      await expect(card(page).locator('.land-today-top .land-today-nm')).toHaveText('Saturday Social Ride');
      const g = await page.evaluate(`(()=>{const q=s=>document.querySelector('.land-today '+s).getBoundingClientRect(),b=q('.land-today-b'),n=q('.land-today-nm'),k=q('.land-today-k');
        return{above:n.bottom<=k.top+.5,inside:n.left>=b.left-.5&&n.right<=b.right+.5,fits:document.documentElement.scrollWidth<=window.innerWidth,size:getComputedStyle(document.querySelector('.land-today .land-today-nm')).fontSize};})()`);
      expect(g, String(w)).toEqual({ above: true, inside: true, fits: true, size: '26px' }); // the card's headline (the user, 2026-12-31: "make the name bigger")
    }
    await rider(page, { rows: [bk({ session_id: TUE, session_date: TUE, price: 57.5, queue_num: 7 })] });
    await expect(card(page).locator('.land-today-nm')).toHaveText(/\S/); // a circuit night is named too
  });

  test('a circuit night keeps its one line; the number is the chip there too', async ({ page }) => {
    await rider(page, { rows: [bk({ session_id: TUE, session_date: TUE, price: 57.5, queue_num: 7 })] });
    await expect(card(page).locator('.land-today-2')).toHaveCount(0);
    await expect(card(page).locator('.land-today-t')).toHaveText('9 PM - 11 PM');
    await expect(card(page).locator('.land-today-top .land-today-n')).toHaveText('#7');
  });

  test('Arabic at 360 px: the hours are whole, the chip stands at the far end of the day\'s line', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await rider(page, { lang: 'ar' });
    expect(await two(page)).toEqual([['التجمع', '6\u00a0ص'], ['الانطلاق', '6:30\u00a0ص']]);
    const g = await page.evaluate(`(()=>{const q=s=>document.querySelector('.land-today '+s).getBoundingClientRect(),c=[...document.querySelectorAll('.land-today .land-today-c b')].map(e=>e.getBoundingClientRect()),k=q('.land-today-k'),n=q('.land-today-n'),t=q('.land-today-top');
      return{oneLine:c.every(r=>r.height<34),mirrored:c[1].right<c[0].left,chipAtEnd:n.right<k.left&&Math.abs(n.left-t.left)<1};})()`);
    expect(g).toEqual({ oneLine: true, mirrored: true, chipAtEnd: true });
  });

  test('the line a ticket and a row print is the same words as before', async ({ page }) => {
    await rider(page);
    expect(await page.evaluate(`[sessionTime(_sessGet('${SAT}-sat')),sessionTime(_sessGet('${TUE}')),_sessTwo(_sessGet('${TUE}'))]`)).toEqual(['Gathering 6 AM · Start 6:30 AM', '9 PM - 11 PM', null]);
  });
});

test.describe('@customer:tickets Bookings says the count once (50)', () => {
  const head = (page: Page) => page.locator('#tab-myrides #mr-h-up');
  const open = async (page: Page) => { await page.evaluate(`setCustTab('myrides')`); await expect(head(page)).toHaveCount(1); };

  test('under the links the first heading is not drawn again; it stays for the jump and a screen reader', async ({ page }) => {
    await rider(page, { rows: [bk(), bk({ id: 'q2', session_id: TUE, session_date: TUE, queue_num: 7 }), past()] });
    await open(page);
    await expect(page.locator('#tab-myrides .mr-jump .mr-jump-a')).toHaveText(['Upcoming 2', 'Past 1']);
    await expect(head(page)).toHaveClass(/\bmr-h-off\b/);
    await expect(head(page)).toHaveText('Upcoming2');
    const b = (await head(page).boundingBox())!;
    expect(b.width).toBeLessThanOrEqual(1);
    expect(b.height).toBeLessThanOrEqual(1);
    await expect(page.locator('#tab-myrides #mr-h-past')).toBeVisible(); // the later headings stay
    expect((await page.locator('#tab-myrides #mr-h-past').boundingBox())!.height).toBeGreaterThan(10);
    await page.locator('#tab-myrides .mr-jump-a').first().click();
    expect(await page.evaluate(`document.activeElement&&document.activeElement.id`)).toBe('mr-h-up');
  });

  test('no links, or links that do not begin with Upcoming: the heading is drawn', async ({ page }) => {
    await rider(page, { rows: [bk(), past()] }); // two things: a short page has no links
    await open(page);
    await expect(page.locator('#tab-myrides .mr-jump')).toHaveCount(0);
    await expect(head(page)).not.toHaveClass(/\bmr-h-off\b/);
    await expect(head(page)).toBeVisible();
    await page.evaluate(`(()=>{const q=getQueue();q.forEach(e=>{if(e.id==='q1')e.status='cancelled';});q.push({...q.find(e=>e.id==='o1'),id:'o2',sessionId:'2026-11-28',sessionDate:'2026-11-28'});renderMyRides();})()`);
    await expect(page.locator('#tab-myrides .mr-jump .mr-jump-a').first()).toContainText('Cancelled');
    await expect(head(page)).not.toHaveClass(/\bmr-h-off\b/);
    await expect(head(page)).toBeVisible();
  });
});

test.describe('@customer:account a dot on Account while an update is unread (43)', () => {
  test('a rider outside the Community: the dot on the tab and the avatar, named, never a number; Updates first in Settings; read, it goes', async ({ page }) => {
    await rider(page, { mem: false, unread: { ok: true, n: 2, comm: 0 }, fx: { 'rpc:customer_updates': { ok: true, rows: [] } } });
    await expect.poll(() => dots(page)).toEqual([true, true, true]);
    await expect(page.locator('#bnav-account')).toHaveAttribute('aria-label', 'Account, new');
    await expect(page.locator('#topbar-right .cust-topbar-link')).toHaveAccessibleName(/^Account, new: /);
    expect(await page.evaluate(`(()=>{const s=getComputedStyle(document.querySelector('#topbar-right .cust-topbar-link'),'::after');return[s.content,s.width,s.height];})()`)).toEqual(['""', '9px', '9px']);
    await expect(page.locator('#bnav-account-lbl')).toHaveText('Account'); // the label itself carries no count
    await page.evaluate(`setCustTab('account')`);
    expect(await dots(page)).toEqual([false, false, false]); // never while Account is open: the row says it there
    const way = page.locator('#tab-account .acc-menu #acc-r-updates');
    await expect(way).toBeVisible();
    await expect(way.locator('.acc-row-v')).toHaveText('2');
    expect(await page.evaluate(`(()=>{const r=document.getElementById('acc-r-updates');return r.parentElement.firstElementChild===r&&r.closest('.acc-grp').querySelector('.acc-grp-h').textContent===t('accGrpSettings');})()`)).toBe(true);
    await page.evaluate(`custHome()`);
    await expect.poll(() => dots(page)).toEqual([true, true, true]); // still unread
    await page.evaluate(`setCustTab('account')`);
    await way.click();
    await expect.poll(() => page.evaluate(`_inbN()`)).toBe(0); // the list read every row
    await page.evaluate(`custHome()`);
    expect(await dots(page)).toEqual([false, false, false]);
    await expect(page.locator('#bnav-account')).not.toHaveAttribute('aria-label', /.+/);
  });

  test('the avatar keeps the rider\'s name in its own: what the screen shows is what it is called', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await rider(page, { unread: { ok: true, n: 1, comm: 0 }, fx: { 'rpc:customer_updates': { ok: true, rows: [] } } });
    const av = page.locator('#topbar-right .cust-topbar-link');
    await expect(av.locator('.cust-topbar-name')).toBeVisible();
    await expect(av).toHaveAccessibleName(/^Account, new: .*Lina/);
    await page.evaluate(`setCustTab('account')`);
    await expect(av).toHaveAccessibleName(/^Account: .*Lina/);
  });

  test('nothing unread: no dot, and the row is there without a count', async ({ page }) => {
    await rider(page, { unread: { ok: true, n: 0, comm: 0 } });
    await expect.poll(() => page.evaluate(`_inbOk()`)).toBe(true);
    expect(await dots(page)).toEqual([false, false, false]);
    await page.evaluate(`setCustTab('account')`);
    await expect(page.locator('#tab-account .acc-menu #acc-r-updates')).toBeVisible();
    await expect(page.locator('#acc-v-updates')).toHaveText('');
  });

  test('a database without the list: no dot and no row', async ({ page }) => {
    await rider(page, { unread: absent('customer_updates_unread') });
    await expect.poll(() => page.evaluate(`S._inbOff`)).toBe(true);
    expect(await dots(page)).toEqual([false, false, false]);
    await page.evaluate(`setCustTab('account')`);
    await expect(page.locator('#acc-r-updates')).toBeHidden();
  });

  test('Arabic: the dot is named in Arabic', async ({ page }) => {
    await rider(page, { lang: 'ar', unread: { ok: true, n: 1, comm: 0 } });
    await expect.poll(() => dots(page)).toEqual([true, true, true]);
    await expect(page.locator('#bnav-account')).toHaveAttribute('aria-label', 'الحساب، جديد');
  });
});

test.describe('@customer:home the extras wait their turn, never on a ride day, one a visit (42)', () => {
  const tonight = () => bk({ id: 't1', session_id: TODAY, session_date: TODAY, queue_num: 3, price: 57.5 });
  const both = async (page: Page) => { await expect(page.locator('#land-events .svy-card')).toBeVisible(); await expect(page.locator('#land-events .mch-card')).toBeVisible(); };

  test('a booking today: no survey and no collection pop-up; ride news still opens; once the ride is over the survey\'s comes first', async ({ page }) => {
    const t1 = tonight();
    await rider(page, { rows: [t1, past()], survey: SURVEY(), merch: true });
    await both(page);
    expect(await page.evaluate(`[_popqRideDay(),_svyPopWant(),_mchPopWant()]`)).toEqual([true, true, true]); // both are due; the day holds them
    expect(await page.evaluate(`(()=>{renderLandingAvail();return _POPQ.map(x=>x.name).join();})()`)).toBe('svy,mch'); // both ask for their turn, the survey's first
    await drained(page);
    expect(await up(page)).toEqual([false, false]);
    expect(await page.evaluate(`[localStorage.getItem('mm_survey_pop:7:c1'),_mchPopSeen()]`)).toEqual([null, false]); // not counted as shown
    await page.evaluate(put('news', 20));
    await expect.poll(() => seen(page)).toEqual(['news']);
    await page.evaluate(`closeConfirm()`);
    await rideOver(page, t1);
    await expect.poll(() => up(page), { timeout: 8000 }).toEqual([true, false]); // the survey's turn is before the collection's
  });

  test('one extra a visit: after the first, the other waits for the next visit; a place from the waitlist is not an extra', async ({ page }) => {
    await rider(page, { rows: [past()], survey: SURVEY(), merch: true });
    await both(page);
    await expect.poll(async () => (await up(page)).filter(Boolean).length, { timeout: 8000 }).toBe(1);
    const first = (await up(page))[0] ? 'svy' : 'mch'; // whichever was read first had the turn
    await page.locator(first === 'svy' ? '#svy-pop .svy-pop-no' : '#mch-pop .mch-pop-no').click();
    expect(await page.evaluate(`(()=>{renderLandingAvail();return _POPQ.length;})()`)).toBe(1); // the other asks again at every paint of the home
    await drained(page);
    expect(await up(page)).toEqual([false, false]);
    expect(await page.evaluate(`[_popqUsed(),${first === 'svy' ? '_mchPopSeen()' : `localStorage.getItem('mm_survey_pop:7:c1')!==null`}]`)).toEqual([true, false]);
    await page.evaluate(put('place', 10));
    await expect.poll(() => seen(page)).toEqual(['place']); // it keeps its turn after an extra
    await page.evaluate(`closeConfirm()`);
    await page.evaluate(`${put('later', 40)}`);
    await drained(page);
    expect(await seen(page)).toEqual(['place']); // whatever else is added as an extra waits too
    await page.evaluate(`_popqOne=null;renderLandingAvail()`); // another visit
    await expect.poll(() => up(page), { timeout: 8000 }).toEqual(first === 'svy' ? [false, true] : [true, false]);
  });

  test('a survey set to show after a booking: on a ride day it is owed, and comes on the home once the ride is over', async ({ page }) => {
    const t1 = tonight();
    await rider(page, { rows: [t1, past()], survey: SURVEY({ pop_when: 'after_booking' }) });
    await expect(page.locator('#land-events .svy-card')).toBeVisible();
    await page.evaluate(`_svyPopMaybe('booked')`); // the booking's confirmation calls it
    expect(await page.evaluate(`[localStorage.getItem('mm_survey_pop:7:c1:w'),localStorage.getItem('mm_survey_pop:7:c1'),S._svyPopUp===true]`)).toEqual(['1', null, false]);
    expect(await up(page)).toEqual([false, false]);
    await rideOver(page, t1);
    await expect.poll(() => up(page), { timeout: 8000 }).toEqual([true, false]);
    expect(await page.evaluate(`localStorage.getItem('mm_survey_pop:7:c1:w')`)).toBe(null);
    await page.locator('#svy-pop .svy-pop-no').click();
    await page.evaluate(`_popqOne=null;renderLandingAvail()`);
    expect(await page.evaluate(`[_svyPopWant(),_POPQ.some(x=>x.name==='svy')]`)).toEqual([false, false]); // once per person
    expect(await up(page)).toEqual([false, false]);
  });

  test('a booking made for another day: the survey opens on "You\'re booked" and is the visit\'s one', async ({ page }) => {
    await rider(page, { rows: [bk(), past()], survey: SURVEY({ pop_when: 'after_booking' }), merch: true });
    await both(page);
    await expect.poll(() => up(page), { timeout: 8000 }).toEqual([false, true]); // on the home the collection's is due: this survey waits for a booking
    await page.locator('#mch-pop .mch-pop-no').click();
    await page.evaluate(`_svyPopMaybe('booked')`);
    expect(await page.evaluate(`[localStorage.getItem('mm_survey_pop:7:c1:w'),S._svyPopUp===true]`)).toEqual(['1', false]); // the collection's had this visit: owed
    expect(await up(page)).toEqual([false, false]);
    await page.evaluate(`localStorage.removeItem('mm_survey_pop:7:c1:w');_popqOne=null;_svyPopMaybe('booked')`); // a booking on another visit
    await expect.poll(() => up(page)).toEqual([true, false]);
    expect(await page.evaluate(`_popqUsed()`)).toBe(true);
  });

  const NEWS = { ok: true, rows: [{ session_id: TUE, was: { time: '20:00 - 22:00' }, now: { time: '21:00 - 23:00' }, off: false, again: false, reason: null, at: '2026-12-11T10:00:00Z' }] };
  const onTue = () => [bk({ session_id: TUE, session_date: TUE, price: 57.5 }), past()];
  /** What opened first, whenever that was. */
  const first = async (page: Page) => (await page.waitForFunction(`document.querySelector('.nw-dlg')?'news':document.querySelector('#mch-pop .mch-pop')?'mch':''`, undefined, { timeout: 12000 })).jsonValue();
  /** The collection asked for its turn with its file here, and the queue looked at it again. */
  const looked = async (page: Page) => {
    await page.waitForFunction(`_POPQ.some(x=>x.name==='mch')`);
    await page.evaluate(`_popsLoad().then(async()=>{await _popqRun();await _popqRun();})`);
  };

  test('ride news that answers late still opens before the collection\'s pop-up, which comes after it', async ({ page }) => {
    const h = hold(/\/rpc\/customer_session_news(\?|$)/, NEWS);
    await rider(page, { rows: onTue(), merch: true, hold: h });
    await looked(page);
    expect(await up(page)).toEqual([false, false]);
    h.go();
    expect(await first(page)).toBe('news');
    await page.evaluate(`closeConfirm()`);
    await expect.poll(() => up(page), { timeout: 8000 }).toEqual([false, true]);
  });

  test('a race result still being asked for holds an extra; with nothing to show, or no answer in 8 seconds, the extra opens', async ({ page }) => {
    const h = hold(/\/rpc\/customer_race_news(\?|$)/, { ok: true, sessions: {}, latest: null, race: null, dot: false });
    await rider(page, { rows: onTue(), merch: true, hold: h });
    await looked(page);
    expect(await up(page)).toEqual([false, false]);
    expect(await page.evaluate(`_popqLate()`)).toBe(true);
    await page.clock.setFixedTime(NOW + 9e3);
    expect(await page.evaluate(`_popqLate()`)).toBe(false);
    await expect.poll(() => up(page), { timeout: 8000 }).toEqual([false, true]);
    h.go();
  });

  test('a first booking and a survey set to show after a booking: the first booking\'s pop-up opens, the survey is owed', async ({ page }) => {
    await rider(page, { rows: [bk({ session_id: TUE, session_date: TUE })], survey: SURVEY({ pop_when: 'after_booking' }) });
    await expect(page.locator('#land-events .svy-card')).toBeVisible();
    await page.evaluate(`(()=>{_fbpEvt={prompt(){}};S.lastTickets=[_qGet('q1')];_fbpArm(S.lastTickets);_svyPopMaybe('booked');})()`); // as the booking's confirmation asks both
    expect(await page.evaluate(`[localStorage.getItem('mm_survey_pop:7:c1:w'),localStorage.getItem('mm_survey_pop:7:c1')]`)).toEqual(['1', null]);
    await expect(page.locator('#bike-info-modal .fbp-dlg')).toBeVisible();
    expect(await up(page)).toEqual([false, false]);
    await page.locator('#fbp-x').click();
    await page.evaluate(`renderLandingAvail()`);
    await drained(page);
    expect(await up(page)).toEqual([false, false]); // one a visit
    await page.evaluate(`_popqOne=null;renderLandingAvail()`);
    await expect.poll(() => up(page), { timeout: 8000 }).toEqual([true, false]);
  });

  test('after a booking, a survey whose file does not come says nothing, takes no turn and is owed', async ({ page }) => {
    const h = hold(/\/rider-parts\/pops\.js/);
    h.go();
    await rider(page, { rows: [bk(), past()], survey: SURVEY({ pop_when: 'after_booking' }), hold: h });
    await expect(page.locator('#land-events .svy-card')).toBeVisible();
    await page.evaluate(`(()=>{window.__to=[];const f=toast;window.toast=(...a)=>{window.__to.push(a[0]);return f(...a);};_svyPopMaybe('booked');})()`);
    await expect.poll(() => page.evaluate(`localStorage.getItem('mm_survey_pop:7:c1:w')`)).toBe('1');
    expect(await page.evaluate(`[window.__to.length,_popqUsed(),S._svyPopUp===true]`)).toEqual([0, false, false]);
  });

  test('after a booking, a survey whose file is slow asks again: not over a dialog, not over the next booking\'s steps', async ({ page }) => {
    await rider(page, { rows: [bk(), past()], survey: SURVEY({ pop_when: 'after_booking' }) });
    await expect(page.locator('#land-events .svy-card')).toBeVisible();
    await page.evaluate(`(()=>{const f=_popsLoad;window._popsLoad=()=>window.__file=new Promise(x=>{window.__go=x;}).then(f);_svyPopMaybe('booked');confirmDialog({title:'x',body:'y',confirmLabel:'OK',onConfirm:()=>{}});})()`); // the file is on its way
    await page.evaluate(`(async()=>{window.__go();await window.__file;await new Promise(x=>requestAnimationFrame(x));})()`); // and has come
    expect(await up(page)).toEqual([false, false]);
    expect(await page.evaluate(`_popqUsed()`)).toBe(false);
    await page.evaluate(`closeConfirm();S.lastTickets=null;setCustTab('register');_svyPopMaybe('booked')`);
    expect(await page.evaluate(`[localStorage.getItem('mm_survey_pop:7:c1:w'),_popqUsed()]`)).toEqual(['1', false]);
    expect(await up(page)).toEqual([false, false]);
  });

  test('an extra that drew nothing does not take the visit\'s one; a signed-out page queues nothing', async ({ page }) => {
    await rider(page, { rows: [past()] });
    await page.evaluate(`_popq('quiet',45,()=>true,()=>false);_popq('later',60,()=>true,()=>Promise.resolve(false))`);
    await expect.poll(() => page.evaluate(`_POPQ.length`), { timeout: 8000 }).toBe(0);
    expect(await page.evaluate(`_popqUsed()`)).toBe(false);
    await page.evaluate(put('shown', 40));
    await expect.poll(() => seen(page)).toEqual(['shown']);
    expect(await page.evaluate(`_popqUsed()`)).toBe(true);
    await page.evaluate(`closeConfirm();S.loggedIn=null;clearSession();${put('nobody', 40)}`);
    expect(await page.evaluate(`_POPQ.length`)).toBe(0);
  });

  test('a new badge and the ask about an old comment are extras: held on a ride day, and their own marks are left alone', async ({ page }) => {
    const t1 = tonight();
    await rider(page, { rows: [t1, past()] });
    await page.evaluate(`(()=>{const q=_popq;window.__q=[];window._popq=function(n,...a){window.__q.push(n);return q(n,...a);};
      window.__b=0;window._bdgCelebrate=()=>{window.__b++;};S._tstOn=true;window.__t=0;window._tstLoad=()=>{window.__t++;return Promise.resolve(false);};setCustTab('account');_tstAskCheck();})()`);
    await expect.poll(() => page.evaluate(`['bdg','tst'].every(n=>window.__q.includes(n))`)).toBe(true); // both asked for their turn
    await drained(page);
    expect(await page.evaluate(`[window.__b,window.__t,(S._tstAskAt||{}).c1||0]`)).toEqual([0, 0, 0]); // neither ran, and the ask's day was not counted
    t1.status = 'done';
    await page.evaluate(`(()=>{getQueue().forEach(e=>{if(e.id==='t1')e.status='done';});renderAccount();_tstAskCheck();})()`);
    await expect.poll(() => page.evaluate(`[window.__b>0,window.__t]`), { timeout: 8000 }).toEqual([true, 1]);
    expect(await page.evaluate(`_popqUsed()`)).toBe(false); // neither drew anything
  });
});
