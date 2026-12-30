import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';

// booking-ux-6 and rental-industry-6 (20261228120000): a rider of a party accepts the waiver on their own phone by a link, and a
// rider gives an unpaid single place to another account. All data is made up.
const CODE = 'ab12cd34'.repeat(6), NIGHT = '2099-02-03';
const H = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const sess = (o: object = {}) => ({ id: NIGHT, day: 'Tuesday', session_date: NIGHT, capacity: 20, status: 'open', created_at: 1, location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 20 }), ...o });
const bk = (id: string, name: string, num: number, o: object = {}) => ({ id, session_id: NIGHT, session_date: NIGHT, session_day: 'Tuesday', name, customer_id: 'c1', queue_num: num, status: 'waiting', paid: false, price: 75, height: 176, size: 'M',
  type_preference: 'Hybrid', registered_at: '2099-01-01T10:00:00Z', ...o });
const BIZ = [{ key: 'biz.public', value: { give_kinds: ['jcc'] } }];

type Call = Record<string, unknown>;
async function rpc(page: Page, fn: string, ans: (b: Call) => { status?: number; body: unknown }) {
  const calls: Call[] = [];
  await page.route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H });
    const b = r.request().postDataJSON() || {}; calls.push(b); const a = ans(b);
    return r.fulfill({ status: a.status || 200, headers: H, body: JSON.stringify(a.body) });
  });
  return calls;
}
async function rider(page: Page, rows: unknown[], o: { s?: object; site?: unknown[]; lang?: string } = {}) {
  const s = sess(o.s);
  await page.clock.setFixedTime(new Date('2099-02-01T12:00:00+03:00'));
  await stubSupabase(page, { sessions: [s], 'rpc:list_sessions': [s], bikes: [], customers: [], queue_entries: rows, 'rpc:my_bookings': rows, site_content: o.site || [] } as never);
  await loginCustomer(page, { id: 'c1', name: 'Omar Rider' });
  await page.addInitScript(() => {
    const w = window as unknown as { __sh: unknown[] }; w.__sh = [];
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: unknown) => { w.__sh.push(d); } });
  });
}
const openMine = async (page: Page, lang = 'en') => {
  await page.goto('/'); await waitForSb(page); await page.evaluate(`setLang('${lang}');setCustTab('myrides')`);
};
const inside = async (page: Page, sel: string) => {
  const b = (await page.locator(sel).boundingBox())!, v = page.viewportSize()!;
  expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(v.width + 1);
};

test.describe('the waiver on a companion\'s own phone', () => {
  const PARTY = [bk('q1aaaaaa', 'Omar Rider', 7), bk('q2abcdef', 'Salma Rider', 8)];

  test('the booker sends one rider\'s link; accepted, the pop-up says so; without the function no button', async ({ page }) => {
    await rider(page, PARTY);
    await openMine(page);
    await rpc(page, 'customer_ticket_link', () => ({ body: { ok: true, code: 'c0de'.repeat(12) } }));
    let ans: { status?: number; body: unknown } = { body: { ok: true, code: CODE } };
    const calls = await rpc(page, 'customer_waiver_link', () => ans);
    const b = page.locator('.mt-send').first(), x = page.locator('.mt-pop .ev-info-x');
    await b.click();
    await page.locator('#mt-wv').click();
    await expect.poll(() => page.evaluate('window.__sh.length')).toBe(1);
    const s = await page.evaluate('window.__sh[0]') as { text: string; url: string };
    expect(s.url).toMatch(new RegExp(`/#wv=${CODE}$`)); expect(s.text).not.toMatch(/Salma|Omar/);
    expect(calls[0]).toEqual({ p_id: 'c1', p_token: 'tok-spec', p_entry_id: 'q2abcdef' });
    await x.click();
    ans = { body: { ok: true, done: true } }; await b.click();
    await expect(page.locator('.mt-pop .mt-wv')).toHaveText('Waiver accepted'); await expect(page.locator('#mt-wv')).toHaveCount(0);
    await x.click();
    ans = { status: 404, body: { code: 'PGRST202', message: 'Could not find the function public.customer_waiver_link' } }; await b.click();
    await expect(page.locator('#mt-go')).toBeEnabled(); await expect(page.locator('#mt-wv,.mt-wv')).toHaveCount(0);
  });

  const OPEN = { ok: true, done: false, first: 'Salma', date: NIGHT, time: '21:00 - 23:00', ek: null, rk: null, title: null, title_ar: null };
  for (const lang of ['en', 'ar']) {
    test(`the link opens the waiver with no account, and accepting sends the version read (${lang})`, async ({ page }) => {
      await stubSupabase(page, {});
      await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }, lang);
      const opened = await rpc(page, 'waiver_open', () => ({ body: OPEN }));
      const acc = await rpc(page, 'waiver_accept', () => ({ body: { ok: true } }));
      await page.goto('/#wv=' + CODE);
      const box = page.locator('.wvl-box');
      await expect(box.locator('.wg-text')).toBeVisible();
      expect(page.url()).not.toContain(CODE); // off the address
      await expect(box).toContainText('Salma');
      await expect(box.locator('.wg-text')).toHaveText(await page.evaluate(`t('waiverBody')`) as string);
      await expect(box.locator('.pg-btn')).toBeDisabled();
      await inside(page, '.wvl-box');
      await page.screenshot({ path: `test-results/web26-waiver-${lang}-${page.viewportSize()!.width}.png` });
      await box.locator('.wg-cb').check(); await box.locator('.pg-btn').click();
      await expect(box.locator('#wvl-title')).toHaveText(lang === 'ar' ? 'تمت الموافقة على الإقرار' : 'Waiver accepted');
      expect(opened[0]).toEqual({ p_code: CODE });
      expect(acc).toEqual([{ p_code: CODE, p_version: await page.evaluate('WAIVER_VERSION') }]);
      expect(await page.evaluate(() => sessionStorage.getItem('cq_wvl'))).toBeNull();
      await box.locator('.afx-link').click(); await expect(box).toHaveCount(0);
      expect(await page.evaluate(`document.body.classList.contains('fix-open')`)).toBe(false);
    });
  }

  test('an ended link says so; no signal keeps it for Try again; a swimmer reads the swimming waiver', async ({ page }) => {
    await stubSupabase(page, {});
    let a: { status?: number; body: unknown } = { status: 500, body: { message: 'x' } };
    await rpc(page, 'waiver_open', () => a);
    await page.goto('/#wv=' + CODE);
    await expect(page.locator('#wvl-title')).toHaveText('Something went wrong on our side. Try again in a minute.');
    a = { body: { ...OPEN, ek: 'community', rk: 'swim' } };
    await page.locator('.wvl-box .pg-btn').click();
    await expect(page.locator('.wvl-box .wg-text')).toHaveText(await page.evaluate(`t('swimWaiverBody')`) as string);
    a = { body: { ok: false, error: 'gone' } }; await page.reload();
    await expect(page.locator('#wvl-title')).toHaveText('The link no longer works');
  });

  test('the desk sees who accepted in the check-in, and nothing without the function', async ({ page }) => {
    const rows = PARTY.map((r) => ({ ...r, paid: true, phone: '' }));
    await page.clock.setFixedTime(new Date('2099-02-03T19:00:00+03:00'));
    await stubSupabase(page, { sessions: [sess()], bikes: [], queue_entries: rows, 'rpc:staff_waiver_accepts': ['q2abcdef'] } as never);
    await unlockStaff(page); await page.goto('/'); await waitForSb(page);
    await page.evaluate(`S._staffAuthed=true;S.staffTab='queue';S.sfSession='${NIGHT}';renderStaffQueue();showCheckinModal('q2abcdef')`);
    await expect(page.locator('#checkin-modal .ci-wvok')).toBeVisible();
    await expect(page.locator('#checkin-modal .ci-wvok')).toHaveText('Waiver accepted');
    await page.evaluate(`closeCheckinModal(true);showCheckinModal('q1aaaaaa')`);
    await expect(page.locator('#checkin-modal .ci-wvok')).toBeHidden();
  });
});

test.describe('give my place', () => {
  const ONE = [bk('q1aaaaaa', 'Omar Rider', 7)];
  const more = async (page: Page) => page.locator('#tab-myrides .ticket-card').first().getByRole('button', { name: /^More/ }).click();

  test('off until an admin picks the kind; never on a paid booking, a party or a ride staff approve', async ({ page }) => {
    await rider(page, ONE); await openMine(page); await more(page);
    await expect(page.locator('.tk-act').first()).toBeVisible(); await expect(page.locator('.tk-act-give')).toHaveCount(0);
    const ok = (js: string) => page.evaluate(`(()=>{const was=_BIZ;_BIZ={give_kinds:['jcc']};const e={...S.queue[0]},s={...S.sessions[0]};${js};const r=_gvpOk(s,e);_BIZ=was;return r})()`);
    expect(await ok('')).toBe(true);
    for (const js of ['e.paid=true', `e.status='waitlist'`, `e.typePreference='Any'`, `s.required_tag_id='t1'`, 's.needs_approval=true', `s.event_kind='community';s.ride_kind='yoga'`]) expect(await ok(js), js).toBe(false);
  });

  test('a number is offered the place; waiting, taken back; an odd number is refused here', async ({ page }) => {
    await rider(page, ONE, { site: BIZ }); let tail: string | null = null;
    const calls = await rpc(page, 'customer_give_place', (b) => { if (b.p_op === 'give') tail = '4567'; if (b.p_op === 'back') tail = null; return { body: b.p_op === 'back' ? { ok: true } : { ok: true, tail, ends: null } }; });
    await rpc(page, 'customer_given_places', () => ({ body: { ok: true, items: [] } }));
    await openMine(page); await more(page); await page.locator('.tk-act-give').click();
    await page.locator('#gvp-num').fill('12'); await page.locator('#gvp-go').click();
    await expect(page.locator('.gvp-pop .mt-say')).toHaveText('Enter a phone number of at least 7 digits.'); expect(calls).toHaveLength(1);
    await inside(page, '.gvp-pop');
    await page.screenshot({ path: `test-results/web26-give-${page.viewportSize()!.width}.png` });
    await page.locator('#gvp-num').fill('٠٥٠١٢٣٤٥٦٧'); await page.locator('#gvp-go').click();
    await expect(page.locator('.gvp-pop .mt-say')).toHaveText('Waiting for an answer from …4567');
    expect(calls[1]).toEqual({ p_id: 'c1', p_token: 'tok-spec', p_entry_id: 'q1aaaaaa', p_op: 'give', p_phone: '+966501234567' });
    await page.locator('#gvp-back').click(); await expect(page.locator('#gvp-num')).toBeVisible();
  });

  for (const lang of ['en', 'ar']) {
    test(`the receiver reads the waiver and takes it; a refusal is said in words (${lang})`, async ({ page }) => {
      await rider(page, [], { site: BIZ });
      const it = { id: '11111111-1111-4111-8111-111111111111', session: NIGHT, type: 'Hybrid', ends: '2099-02-02T12:00:00+03:00' };
      let ans: { status?: number; body: unknown } = { status: 400, body: { code: 'P0001', message: 'ONE_PER_SESSION' } };
      await rpc(page, 'customer_given_places', () => ({ body: { ok: true, items: [it] } }));
      const calls = await rpc(page, 'customer_take_place', () => ans);
      await openMine(page, lang);
      const card = page.locator('.gvp-card'); await expect(card).toContainText(lang === 'ar' ? 'عُرض عليك مكان' : 'A place is offered to you');
      await expect(card).not.toContainText(/Omar|SAR/);
      await inside(page, '.gvp-card');
      await page.screenshot({ path: `test-results/web26-offer-${lang}-${page.viewportSize()!.width}.png` });
      await card.locator('.btn-primary').click();
      const go = page.locator('#gvk-go'); await expect(go).toBeDisabled();
      await expect(page.locator('.gvp-take .wg-text')).toBeVisible(); await inside(page, '.gvp-take');
      await page.locator('#gvk-ok').check();
      await page.screenshot({ path: `test-results/web26-take-${lang}-${page.viewportSize()!.width}.png` });
      await go.click();
      await expect(page.locator('.gvp-take [role=alert]')).toHaveText(await page.evaluate(`t('errAlreadyBooked')`) as string);
      ans = { body: { ok: true, id: 'n1' } }; await go.click();
      await expect(page.locator('.gvp-take')).toHaveCount(0); await expect(card).toHaveCount(0);
      expect(calls[1]).toEqual({ p_id: 'c1', p_token: 'tok-spec', p_give: it.id, p_waiver: await page.evaluate('WAIVER_VERSION') });
    });
  }

  test('No, thanks lets it go; without the function nothing is drawn', async ({ page }) => {
    await rider(page, [], { site: BIZ });
    await rpc(page, 'customer_given_places', () => ({ body: { ok: true, items: [{ id: 'x1', session: NIGHT, type: 'Hybrid', ends: '2099-02-02T12:00:00+03:00' }] } }));
    const calls = await rpc(page, 'customer_take_place', () => ({ body: { ok: true } }));
    await openMine(page); await page.locator('.gvp-card .btn-secondary').click();
    await expect(page.locator('.gvp-card')).toHaveCount(0); expect(calls[0].p_no).toBe(true);
    await page.evaluate(`S._gvp=null;S._gvpGone=true;renderMyRides()`); await expect(page.locator('#gvp-slot')).toHaveCount(0);
  });

  test('Settings > Business: the kinds are ticked, none by default', async ({ page }) => {
    await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [] } as never); await unlockStaff(page); await page.goto('/'); await waitForSb(page);
    const h = await page.evaluate(`(()=>{const f=BIZ_CARDS.find(c=>c[0]==='give');return JSON.stringify([f&&f[3],GV_KINDS.map(k=>_ssKindName(k))])})()`) as string;
    expect(h).toContain('givekinds'); expect(JSON.parse(h)[1].every((x: string) => x)).toBe(true);
  });
});
