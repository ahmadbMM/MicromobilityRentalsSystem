import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, captureBookingRows, waitForSb, unlockStaff, type Fixtures } from './helpers/supabase';
import { otherPhone } from './helpers/iphone';

// After the ride (the owner's picks of 2026-12-25; migration 20261227180000): a low score ends on one button that opens a
// WhatsApp chat with the message typed; one pop-up for those who raced (their place and time, their medal, the next race) and
// a dot on Results for everyone else, with the ways a post was opened counted; staff's "Show to everyone"; the chat's row on the
// Community tab; Add to Home Screen as a row of Account. Every Supabase call is stubbed, the names are invented.

type Row = Record<string, unknown>;
type Call = { fn: string; body: Row };
const NOW = Date.parse('2026-12-29T14:30:00Z');
const RACE = '2026-12-26-rm', NEXT = '2027-01-08-vl';
const ses = (id: string, k: string, title: string, o: Row = {}): Row => ({ id, session_date: id.slice(0, 10), day: k === 'rm10k' ? 'Saturday' : 'Friday', status: 'open', capacity: 40, spots: 40, created_at: 1,
  event_kind: 'community', ride_kind: k, title, needs_approval: false, open_to_all: true, bike_slots: '{"_time":"17:00 - 19:00"}', ...o });
const SESS = [ses(RACE, 'rm10k', 'Build Up Race', { status: 'closed' }), ses(NEXT, 'vlap', 'Victory Lap')];
const raced = { id: 'q1abcdef', name: 'Sara Haddad', customer_id: 'c1', session_id: RACE, session_day: 'Saturday', session_date: '2026-12-26', queue_num: 4, type_preference: 'None', size: 'M', status: 'done', paid: true,
  price: 0, rating_exp: 9, registered_at: '2026-12-20T10:00:00Z', checked_out_at: '2026-12-26T18:00:00Z' };
const post = { id: 21, event: 'Build Up Race', event_ar: 'السباق التحضيري', title: 'Build Up Race results', title_ar: 'نتائج السباق التحضيري', date: '2026-12-26', link: null, photo: false, sessions: [RACE], rows: 0,
  members_only: false, published_at: '2026-12-27T10:00:00Z', detailed: true };
const link = { link: 31, status: 'linked', legs: [], at: '2026-12-28T10:00:00Z', result: { id: 21, event: post.event, event_ar: post.event_ar, title: post.title, title_ar: post.title_ar, date: post.date },
  contest: { k: 'w', name: 'Women 10 km', name_ar: 'سيدات 10 كم' }, row: { id: 'p7', k: 'w', n: 'Sara Haddad', r: 3, t: '52:10' }, n: 40 };
const medal = { slug: 'rm_buildup', icon: 'rm10k', color: 'orange', name: 'Build Up 10K', name_ar: 'التحضيري 10 كم', system: true, given: false, note: null, at: '2026-12-25T21:00:00Z' };
const race = (o: Row = {}): Row => ({ why: 'result', post, links: [link], medal, rids: [21], lids: [31], slugs: ['rm_buildup'], ...o });
const news = (o: Row = {}): Row => ({ ok: true, sessions: {}, latest: post, race: null, dot: false, ...o });
const absent = (fn: string) => ({ __rpcError: { status: 404, code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache` } });

function log(page: Page) {
  const out: Call[] = [];
  page.on('request', (r) => { const m = /\/rpc\/(\w+)/.exec(r.url()); if (m && r.method() === 'POST') { let body = {}; try { body = r.postDataJSON() || {}; } catch { /* none */ } out.push({ fn: m[1]!, body }); } });
  return out;
}
async function boot(page: Page, fx: Fixtures = {}, path = '/', lang = 'en') {
  const calls = log(page);
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: SESS, bikes: [], customers: [], queue_entries: [], 'rpc:community_member': false, 'rpc:customer_race_seen': { ok: true }, 'rpc:result_open': { ok: true },
    'rpc:results_list': { ok: true, items: [post], signed_in: true }, 'rpc:result_get': { ok: true, item: { ...post, detailed: false, body: 'Well done', standings: [], photo_url: null } }, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', gender: 'female', birth_date: '1995-05-05' });
  await captureBookingRows(page);
  await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  await page.goto(path);
  await waitForSb(page);
  return calls;
}
const box = (page: Page) => page.locator('#confirm-modal .rsl-race');
const of = (calls: Call[], fn: string) => calls.filter((c) => c.fn === fn).map((c) => c.body);

test.describe('@customer:account after a race', () => {
  test('one pop-up on whatever page: place and time, the medal with Share, the next race; remembered at once and not again', async ({ page }) => {
    const calls = await boot(page, { queue_entries: [raced], 'rpc:customer_race_news': news({ race: race() }) }, '/my-bookings');
    await expect(box(page)).toBeVisible();
    await expect(box(page).locator('#rsl-pop-t')).toHaveText('Build Up Race results');
    await expect(box(page).locator('.rsb-place')).toHaveText('3');
    await expect(box(page).locator('.rsb-time')).toHaveText('52:10');
    await expect(box(page)).not.toContainText('40'); // the place, never "of N"
    await expect(box(page).locator('.rsl-race-md svg')).toHaveCount(1);
    await expect(box(page).locator('.rsl-race-next')).toHaveText(/^Victory Lap · Book Fri 8 Jan$/);
    await expect(box(page).locator('.btn-primary')).toHaveCount(1); // one main button
    await expect(box(page).locator('.rsl-mine')).toBeFocused();
    expect(of(calls, 'customer_race_seen')).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_rids: [21], p_links: [31], p_medals: ['rm_buildup'] }]);
    await box(page).locator('.rsl-mine').click();
    await expect(page.locator('#rsl-page .rsb-title')).toHaveText('Build Up Race results');
    await expect.poll(() => of(calls, 'result_open')).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_rid: 21, p_how: 'pop' }]);
    await page.locator('.rsl-pg-x').click();
    await page.evaluate(`_forceRatingPrompt()`);
    await page.waitForTimeout(900);
    await expect(box(page)).toHaveCount(0);
    expect(of(calls, 'customer_race_news')).toHaveLength(1);
    // and Account does not celebrate the same medal again
    await page.evaluate(`setCustTab('account')`);
    await page.waitForTimeout(500);
    await expect(page.locator('#badge-pop')).toHaveCount(0);
  });

  test('a place from the waitlist, a changed ride and a race all waiting: one after the other, in that order', async ({ page }) => {
    const N = '2026-12-31', night = { id: N, session_date: N, day: 'Thursday', status: 'open', capacity: 40, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_collect":"20:15","_total":40}' };
    const seat = { id: 'n1', name: 'Sara Haddad', customer_id: 'c1', session_id: N, session_day: 'Thursday', session_date: N, queue_num: 7, type_preference: 'Hybrid', size: 'M', height: 170, status: 'waiting', paid: false, price: 57.5, approval: null, waiver_version: 'v1',
      registered_at: '2026-12-20T10:00:00Z', promoted_at: '2026-12-29T14:00:00Z', wl_told_at: null, coming_at: null, come_time: null, here_at: null };
    await boot(page, { sessions: [...SESS, night], queue_entries: [raced, seat], 'rpc:customer_race_news': news({ race: race() }), 'rpc:customer_wl_told': { ok: true }, 'rpc:customer_session_news_seen': { ok: true },
      'rpc:customer_session_news': { ok: true, rows: [{ session_id: N, was: { time: '20:00 - 22:00' }, now: { time: '21:00 - 23:00' }, off: false, again: false, at: '2026-12-29T13:00:00Z' }] } });
    const any = page.locator('#confirm-modal [role="dialog"]');
    await expect(any).toContainText('You have a place');
    await expect(any).toHaveCount(1);
    await page.evaluate(`closeConfirm()`);
    await expect(page.locator('.nw-dlg')).toBeVisible({ timeout: 15000 });
    await expect(any).toHaveCount(1);
    await page.locator('.nw-ok').click();
    await expect(box(page)).toBeVisible({ timeout: 15000 });
    await expect(any).toHaveCount(1);
  });

  test('Share opens the medal as a picture; the next race opens its date', async ({ page }) => {
    await boot(page, { queue_entries: [raced], 'rpc:customer_race_news': news({ race: race() }) }, '/my-bookings');
    await box(page).locator('.rsl-race-shr').click();
    await expect(box(page)).toHaveCount(0);
    await expect(page.locator('#badge-pop #shr-img')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.evaluate(`window._featOpen=(id)=>{window.__next=id;};_rsfRacePop(${JSON.stringify(race())})`);
    await box(page).locator('.rsl-race-next').click();
    expect(await page.evaluate('window.__next')).toBe(NEXT);
  });

  test('no linked result: Find your result; no race open: no button for one', async ({ page }) => {
    await boot(page, { sessions: [SESS[0]], queue_entries: [raced], 'rpc:customer_race_news': news({ race: race({ why: 'post', links: [], lids: [] }) }) }, '/my-bookings');
    await expect(box(page).locator('.btn-primary')).toHaveText('Find your result');
    await expect(box(page).locator('.rsb-place, .rsl-race-next')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(box(page)).toHaveCount(0);
  });

  test('a medal alone; one this phone has shown already is not shown again, and the account is told', async ({ page }) => {
    const alone = race({ why: 'medal', post: null, links: [], rids: [], lids: [] });
    let calls = await boot(page, { queue_entries: [raced], 'rpc:customer_race_news': news({ race: alone }) }, '/my-bookings');
    await expect(box(page).locator('#rsl-pop-t')).toHaveText('Build Up 10K');
    await expect(box(page).locator('.btn-primary')).toHaveText('Share');
    expect(await page.evaluate(`localStorage.getItem('cq_bdg_rmb_c1')`)).toBe('1');
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    calls = await boot(page, { queue_entries: [raced], 'rpc:customer_race_news': news({ race: alone }) }, '/my-bookings');
    await expect.poll(() => of(calls, 'customer_race_seen').map((b) => b.p_medals)).toEqual([['rm_buildup']]);
    await expect(box(page)).toHaveCount(0);
  });

  test('a rider who did not race: a dot on Results, no pop-up; opening Results clears it, and the way a post was opened is told', async ({ page }) => {
    const calls = await boot(page, { 'rpc:customer_race_news': news({ dot: true }) }, '/my-bookings');
    const tabs = page.locator('#customer-tab-nav [data-ctab="rsec"], #bnav-rsec');
    await expect(page.locator('#bnav-rsec')).toHaveClass(/\bhas-dot\b/);
    await expect(page.locator('#bnav-rsec')).toHaveAttribute('aria-label', 'Results, new');
    await page.waitForTimeout(900);
    await expect(page.locator('#confirm-modal .rsl-box')).toHaveCount(0);
    await page.evaluate(`S._rsecPart='board';setCustTab('rsec')`); // left on Leaderboards: the dot is for a post, so Races
    await expect(page.locator('#rsec-host .rsl-item')).toHaveCount(1);
    await expect(tabs.first()).not.toHaveClass(/\bhas-dot\b/);
    expect(of(calls, 'customer_race_seen')).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_tab: true }]);
    await page.locator('#rsec-host .rsl-item').click();
    await expect.poll(() => of(calls, 'result_open').map((b) => b.p_how)).toEqual(['dot']);
    await page.locator('.rsl-pg-x').click();
    await page.evaluate(`setCustTab('myrides');setCustTab('rsec')`);
    await expect(page.locator('#bnav-rsec')).not.toHaveClass(/\bhas-dot\b/);
    await page.locator('#rsec-host .rsl-item').click();
    await expect.poll(() => of(calls, 'result_open').map((b) => b.p_how)).toEqual(['dot', 'menu']);
  });

  test('Results from its own address is a link', async ({ page }) => {
    const calls = await boot(page, { 'rpc:customer_race_news': news() }, '/results');
    await page.locator('#rsec-host .rsl-item').click();
    await expect.poll(() => of(calls, 'result_open').map((b) => b.p_how)).toEqual(['link']);
  });

  test('a database without it: the newest post as before, no pop-up and no dot; no signal: nothing, and no error', async ({ page }) => {
    const errs: string[] = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    const calls = await boot(page, { queue_entries: [raced], 'rpc:customer_race_news': absent('customer_race_news'), 'rpc:results_popup': { ok: true, item: post, sessions: { [RACE]: 21 }, latest: post } }, '/my-bookings');
    await expect.poll(() => of(calls, 'results_popup').length).toBe(1);
    await expect.poll(() => page.evaluate(`_rslHubCard()`)).toContain('Build Up Race results');
    await page.waitForTimeout(900);
    await expect(page.locator('#confirm-modal .rsl-box')).toHaveCount(0);
    await expect(page.locator('#bnav-rsec')).not.toHaveClass(/\bhas-dot\b/);
    await page.route('**/rpc/customer_race_news', (r) => r.abort());
    await page.evaluate(`S._rslP=null;_forceRatingPrompt()`);
    await expect.poll(() => page.evaluate(`!!S._rslP&&!S._rslP.busy`)).toBe(true);
    expect(errs).toEqual([]);
  });

  test('Arabic: the words, the contest and the title are Arabic', async ({ page }) => {
    await boot(page, { queue_entries: [raced], 'rpc:customer_race_news': news({ race: race() }) }, '/my-bookings', 'ar');
    await expect(box(page).locator('#rsl-pop-t')).toHaveText('نتائج السباق التحضيري');
    await expect(box(page).locator('.rsb-sub')).toHaveText('سيدات 10 كم');
    await expect(box(page).locator('.rsl-mine')).toHaveText('عرض نتيجتي');
    expect(await box(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
});

test.describe('@customer:rating a low score', () => {
  test('the message is typed with the ride, the date, the booking number, the scores and the causes, in the rider\'s language', async ({ page }) => {
    await boot(page, { queue_entries: [{ ...raced, rating_detail: { form: 'rental', s: { service: 9, bike: 5 }, why: { bike: 'private words' }, causes: ['bike_fault', 'waiting'] } }] }, '/my-bookings');
    const msg = async () => { const u = new URL(await page.evaluate(`_rcxWaHref(_qGet('q1abcdef'))`)); expect(u.origin + u.pathname).toBe('https://wa.me/966566668818'); return u.searchParams.get('text')!.split('\n'); };
    const L = await msg();
    expect(L[0]).toMatch(/^Build Up Race · .*26/);
    expect(L[1]).toBe('MMC-4-q1abcd');
    expect(L.slice(2, 4).every((x) => /(9|5)\/10$/.test(x))).toBe(true);
    expect(L.slice(4)).toEqual(['- Bike problem', '- Waiting']);
    expect(L.join()).not.toContain('private words');
    await page.evaluate(`setLang('ar')`);
    await expect.poll(async () => (await msg())[4]).toMatch(/[\u0600-\u06ff]/);
    await page.evaluate(`(()=>{delete _qGet('q1abcdef').ratingDetail.causes;})()`);
    expect(await msg()).toHaveLength(4); // no cause ticked: none said
  });
});

test.describe('@customer:account Add to Home Screen', () => {
  const offer = `(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=()=>{window.__asked=(window.__asked||0)+1;};window.dispatchEvent(e);})()`;
  test('a row of Account only while the browser can; it opens the same pop-up, any time, and is gone once asked', async ({ page, browserName }, info) => {
    await otherPhone(page, info); // on an iPhone the row is always there
    await boot(page);
    await page.evaluate(`setCustTab('account')`);
    const row = page.locator('#acc-r-home');
    await expect(row).toHaveCount(1);
    await expect(row).toBeHidden();
    await page.evaluate(offer);
    await expect(row).toBeVisible();
    for (let i = 0; i < 2; i++) { // not once only, as after the first booking
      await row.click();
      await expect(page.locator('.fbp-dlg')).toBeVisible();
      await expect(page.locator('.fbp-dlg .btn-wallet')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(page.locator('.fbp-dlg')).toHaveCount(0);
      if (browserName !== 'webkit') await expect(row).toBeFocused(); // Safari gives a tapped button no focus: there is none to hand back
    }
    await row.click();
    await page.locator('#fbp-add').click();
    expect(await page.evaluate('window.__asked')).toBe(1);
    await expect(row).toBeHidden();
  });
  test('the iPhone steps: Share, and from Safari 26 the three dots too, in both places', async ({ page }) => {
    await boot(page);
    const ua = (v: string) => page.evaluate((x) => Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${x} Mobile/15E148 Safari/604.1` }), v);
    const first = page.locator('#bike-info-modal .pi-steps li').first();
    await page.evaluate(`window._fbpHome=()=>'ios'`);
    for (const [v, w] of [['18.5', 'Tap Share'], ['26.0', 'Tap Share, or the three dots and then Share'], ['27.1', 'Tap Share, or the three dots and then Share']]) {
      await ua(v!);
      await page.evaluate(`_fbpOpen()`);
      await expect(first).toHaveText(w!);
      await page.evaluate(`_fbpClose();_pushIosOpen()`);
      await expect(first).toHaveText(w!);
      await page.evaluate(`_pushIosClose()`);
    }
  });
});

test.describe('@customer:members the chat\'s row', () => {
  test('nothing to read: no round button, the row opens the room; somebody writes: the count on both', async ({ page }) => {
    const calls = await boot(page, { 'rpc:community_member': true, 'rpc:chat_peek': { ok: true, n: 0 }, 'rpc:chat_read': { ok: true, rows: [], reset: false, more: false, gone: [], me: { agreed: true, muted: false, until: null } },
      'rpc:hub_pulse': { ok: true, member: true, dot: false, me: null, goals: [], fresh: [] },
      'rpc:hub_feed': { ok: true, today: '2026-12-29', me: null, club: null, goals: [], numbers: null, post: null, announce: [], volunteer: null, birthday: false, awarded: [], year: null } });
    await page.evaluate(`setCustTab('members')`);
    await page.locator('.hub-secs button', { hasText: 'Club' }).click();
    const card = page.locator('#hub-pane-club .cht-card');
    await expect(card).toContainText('Community chat');
    await expect.poll(() => of(calls, 'chat_peek').length).toBeGreaterThan(0); // still asked while hidden
    await expect(page.locator('#cht-fab')).toBeHidden();
    await expect(card.locator('.cht-card-n')).toHaveCount(0);
    await page.evaluate(`S._chtN={id:'c1',at:Date.now(),n:3};_chtFabPaint()`);
    await expect(page.locator('#cht-fab')).toBeVisible();
    await expect(card.locator('.cht-card-n')).toHaveText('3');
    await expect(card.locator('.cht-open')).toHaveAccessibleName('Open · Community chat, 3 new');
    // read to the end while the count was being asked for: the old count does not bring the button back
    expect(await page.evaluate(`(async()=>{const o=sb.rpc;let go;sb.rpc=(f,x)=>f==='chat_peek'?new Promise(r=>{go=()=>r({data:{ok:true,n:3}});}):o.call(sb,f,x);
      while(S._chtPeekBusy)await new Promise(r=>setTimeout(r,20));const w=_chtFabPeek(true);S._chtN={id:'c1',at:Date.now(),n:0};go();await w;sb.rpc=o;return S._chtN.n;})()`)).toBe(0);
    await card.locator('.cht-open').click();
    await expect(page.locator('#cht-page h2')).toHaveText('Community chat');
  });
});

test.describe('@staff:results Show to everyone', () => {
  test('the choice on the post, sent with it; the ways a post was opened in its menu', async ({ page }) => {
    const calls = log(page), item = { ...post, status: 'published', popup: true, to_all: false, seen: 9, opens: { self: 6, pop: 2, dot: 1 }, finishers: 2, links: 1, claims: 0, unmatched: 0 };
    await page.clock.setFixedTime(NOW);
    await stubSupabase(page, { sessions: SESS, queue_entries: [], bikes: [], customers: [], site_content: [], 'rpc:staff_results': [item], 'rpc:staff_result_get': { ...item, standings: [], badge: null, photo_url: null }, 'rpc:staff_result_save': 21 });
    await unlockStaff(page);
    await page.goto('/race-results');
    await waitForSb(page);
    await page.locator('#tab-results .rsx-row .rzt-dots').click();
    const m = page.locator('#confirm-modal .rzp');
    await expect(m.locator('.rzp-opens div dt')).toHaveText(['Shown by itself', 'From the pop-up', 'From the dot on Results']);
    await expect(m.locator('.rzp-opens div dd')).toHaveText(['6', '2', '1']);
    await m.locator('.rzp-edit').click();
    const all = page.locator('#rsx-to_all');
    await expect(all).not.toBeChecked();
    await page.locator('#rsx-popup').uncheck();
    await expect(all).toBeDisabled();
    await page.locator('#rsx-popup').check();
    await all.check();
    await page.locator('#tab-results .rsx-pub').click();
    await expect.poll(() => of(calls, 'staff_result_save').map((b) => (b.p as Row).to_all)).toEqual([true]);
  });
});
