import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// Hours, dates and counts as each language writes them (2026-12-30):
//   - a language that writes the day in 24 hours reads a ride's hours so (21:00 - 23:00); English keeps 9 PM, Arabic 9 م,
//     Urdu its day parts, and the other 12-hour languages AM / PM;
//   - Arabic: the weekday, the day and the month with no comma; hours and minutes in words, counted ("ساعتين و15 دقيقة");
//     one ride and two rides as words; the countdown's units as the unit's own name; one spelling of غدًا and لاحقًا.
// The clock is held at 15:00 in Riyadh on the ride's day; the ride is 18:00 - 20:00 at the circuit, so bikes are collected
// from 17:15. All data is made up.
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { (window as unknown as Record<string, unknown>).__mrAllWhole = true; }); });

const DAY = '2099-02-01', NEXT = '2099-02-02', FAR = '2099-02-20';
const NOW = new Date('2099-02-01T15:00:00+03:00');
const jcc = (id: string, o: Record<string, unknown> = {}) => ({ id, day: 'Sunday', session_date: id, capacity: 20, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"18:00 - 20:00","_total":20}', ...o });
const bk = (o: Record<string, unknown>) => ({ name: 'Spec Rider', customer_id: 'c1', session_day: 'Sunday', queue_num: 7, status: 'waiting', paid: true, price: 75, type_preference: 'Hybrid', registered_at: '2099-01-01T10:00:00Z', ...o });
const done = (n: number) => Array.from({ length: n }, (_, i) => bk({ id: 'p' + i, session_id: '2098-12-0' + (i + 1), session_date: '2098-12-0' + (i + 1), status: 'done', checked_in_at: '2098-12-0' + (i + 1) + 'T15:00:00Z', checked_out_at: '2098-12-0' + (i + 1) + 'T16:00:00Z' }));

async function open(page: Page, lang: string, entries: Record<string, unknown>[] = [bk({ id: 'b1', session_id: DAY, session_date: DAY })]) {
  const sessions = [jcc(DAY), jcc(NEXT, { day: 'Monday' }), jcc(FAR, { day: 'Friday' })];
  await page.clock.setFixedTime(NOW);
  await page.setViewportSize({ width: 390, height: 2400 });
  await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, bikes: [], queue_entries: entries, 'rpc:my_bookings': entries });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/?lang=' + lang);
  await waitForSb(page);
  if (lang !== 'en') await page.waitForFunction((l) => (window as unknown as { _langLoaded(c: string): boolean })._langLoaded(l), lang);
  await page.evaluate("goCustomer('myrides')");
}
const say = (page: Page, lang: string, js: string) => page.evaluate(`(async()=>{setLang('${lang}');for(let i=0;i<80&&!_langLoaded('${lang}');i++)await new Promise(r=>setTimeout(r,50));return ${js};})()`);

test.use({ timezoneId: 'Asia/Riyadh' }); // elsewhere the hours name their zone

test.describe('@customer:lang a ride\'s hours in the language\'s own clock', () => {
  test('French reads 18:00 - 20:00 on the ticket and its collection time; English keeps 6 PM', async ({ page }) => {
    await open(page, 'fr');
    const card = page.locator('#tab-myrides .ticket-card.tk-live');
    await expect(card).toContainText('18:00 - 20:00');
    await expect(card).toContainText('17:15');
    await expect(card).not.toContainText(/\d ?(AM|PM)\b/);
    expect(await say(page, 'en', `fmt12h('18:00 - 20:00')`)).toBe('6 PM - 8 PM');
    await expect(card).toContainText('6 PM - 8 PM');
    await expect(card).not.toContainText('18:00');
  });

  test('the table of hour styles: 24 hours in nine languages, the others as before', async ({ page }) => {
    await open(page, 'en');
    const got: Record<string, unknown> = {};
    for (const l of ['en', 'ar', 'ur', 'hi', 'tl', 'bn', 'ms', 'fr', 'es', 'pt', 'de', 'ja', 'ru', 'zh', 'id', 'ne']) got[l] = await say(page, l, `fmt12h('06:30 - 21:00')`);
    expect(got).toMatchObject({ en: '6:30 AM - 9 PM', ar: '6:30\u00a0ص - 9\u00a0م', ur: '6:30 صبح - 9 رات', hi: '6:30 AM - 9 PM', tl: '6:30 AM - 9 PM', bn: '6:30 AM - 9 PM', ms: '6:30 AM - 9 PM',
      fr: '6:30 - 21:00', es: '6:30 - 21:00', pt: '6:30 - 21:00', de: '6:30 - 21:00', ja: '6:30 - 21:00', ru: '6:30 - 21:00', zh: '6:30 - 21:00' });
    expect(got.id).toMatch(/^6[.:]30 - 21[.:]00$/); // Indonesian writes the minutes after a full stop
    expect(got.ne).toMatch(/^0?6:30 - 21:00$/);     // Nepali, or English where the browser has no Nepali
    for (const v of Object.values(got)) expect(String(v)).not.toMatch(/[٠-٩۰-۹०-९০-৯]/);
    // midnight and noon; a time that is not one stays as it is
    expect(await say(page, 'fr', `[fmt12h('00:05'),fmt12h('12:00'),fmt12h('TBA'),fmt12h('')]`)).toEqual(['0:05', '12:00', 'TBA', '']);
  });

  test('the shared ticket page reads the same clock', async ({ context, page }) => {
    const H = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    const T = { ok: true, state: 'ticket', first: 'Salma', kind: 'jcc', date: '2099-02-03', time: '21:00 - 23:00', title: null, title_ar: null, over: Date.parse('2099-02-04T00:00:00+03:00'), held: false, place: null, place_ar: null, ll: null, url: null,
      loc: 'JCC', num: 8, wl: false, in: false, collect: '20:15', ref: 'MMC-8-q2abcd', id: 'q2abcdef', key: '0123456789abcdef'.repeat(2) };
    await context.route(/\/rest\/v1\/rpc\/ticket_open/, (r) => (r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: H }) : r.fulfill({ status: 200, headers: H, body: JSON.stringify(T) })));
    await page.clock.setFixedTime(new Date('2099-02-03T19:00:00+03:00'));
    await page.addInitScript(() => localStorage.setItem('mm_tl', 'fr'));
    await page.goto('/t/#' + 'c0de'.repeat(12));
    const m = page.locator('main');
    await expect(m.locator('.hrs')).toHaveText('21:00 - 23:00');
    await expect(m.locator('.col')).toContainText('20:15');
    await page.locator('#lang').selectOption('ar');
    await expect(m.locator('.hrs')).toHaveText('9 م - 11 م');
    await expect(m.locator('.day')).toHaveText(/^الثلاثاء 3 فبراير 2099$/); // no comma after the weekday
    await page.locator('#lang').selectOption('en');
    await expect(m.locator('.hrs')).toHaveText('9 PM - 11 PM');
  });
});

test.describe('@customer:lang Arabic counts, dates and words', () => {
  test('the countdown says hours and minutes in words, counted', async ({ page }) => {
    await open(page, 'ar');
    const card = page.locator('#tab-myrides .ticket-card.tk-live');
    await expect(card.locator('.tk-cd')).toHaveText('استلام الدراجة بعد ساعتين و15 دقيقة');
    await page.clock.setFixedTime(new Date('2099-02-01T17:30:00+03:00'));
    await page.evaluate('_cdTick()');
    await expect(card.locator('.tk-cd')).toHaveText('تبدأ بعد 30 دقيقة');
    expect(await page.evaluate(`[1,2,5,11,60,61,120,125,185,1605].map(_cdDur)`)).toEqual(['دقيقة واحدة', 'دقيقتين', '5 دقائق', '11 دقيقة', 'ساعة واحدة', 'ساعة واحدة ودقيقة واحدة',
      'ساعتين', 'ساعتين و5 دقائق', '3 ساعات و5 دقائق', '26 ساعة و45 دقيقة']);
    // English and the other languages read as before
    expect(await say(page, 'en', `[45,60,135].map(_cdDur)`)).toEqual(['45 min', '1 h', '2 h 15 min']);
    await expect(card.locator('.tk-cd')).toHaveText('Starts in 30 min');
    expect(await say(page, 'fr', `[45,135].map(_cdDur)`)).toEqual(['45 min', '2 h 15 min']);
    // Hindi and Urdu put में / میں after the time, so one hour is said in the form that goes before it
    expect(await say(page, 'hi', `t('bwOpensIn').replace('{0}',_cdDur(90))`)).toBe('बुकिंग 1 घंटे 30 मिनट में खुलेगी');
    expect(await say(page, 'ur', `t('bwOpensIn').replace('{0}',_cdDur(90))`)).toBe('بکنگ 1 گھنٹے 30 منٹ میں کھلے گی');
  });

  test('Account says one ride and two rides in words', async ({ page }) => {
    await open(page, 'ar', done(1));
    await page.evaluate("setCustTab('account')");
    const sub = page.locator('#tab-account .acc-id-s');
    await expect(sub).toContainText('جولة واحدة');
    await expect(sub).not.toContainText('1');
    expect(await page.evaluate(`[1,2,3,11,100].map(n=>_tn('mrRidesN',n))`)).toEqual(['جولة واحدة', 'جولتان', '3 جولات', '11 جولة', '100 جولة']);
    expect(await say(page, 'en', `[1,2].map(n=>_tn('mrRidesN',n))`)).toEqual(['1 ride', '2 rides']);
    await expect(sub).toContainText('1 ride');
  });

  test('a day reads weekday, day and month with no comma; the headings and the words are spelled one way', async ({ page }) => {
    await open(page, 'ar', [bk({ id: 'b2', session_id: NEXT, session_date: NEXT, session_day: 'Monday' }), bk({ id: 'b3', session_id: FAR, session_date: FAR, session_day: 'Friday' })]);
    expect(await page.evaluate(`[_fmtD(new Date('2099-02-05T12:00:00Z'),{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'}),_fmtD(new Date('2099-02-05T12:00:00Z'),{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}),_fmtD(new Date('2099-02-05T12:00:00Z'),{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})]`))
      .toEqual(['الخميس 5 فبراير', 'الخميس 5 فبراير', '5 فبراير 2099']);
    const heads = await page.locator('#tab-myrides .mr-day').allTextContents();
    expect(heads).toContain('غدًا');
    expect(heads).toContain('لاحقًا');
    expect(await page.evaluate(`['t1CdD','t1CdH','t1CdM','selectCountryFirst','rateThanks'].map(k=>t(k))`)).toEqual(['يوم', 'ساعة', 'دقيقة', 'يُرجى اختيار البلد أولًا', 'شكرًا على تقييمك.']);
    // the locker terms name their hours as the locker rows above them do
    await page.evaluate('_lkTermsOpen()');
    await expect(page.locator('#lk-terms')).toContainText('6 م - 8 م أو 9 م - 11 م');
    await page.evaluate('_lkTermsClose()');
    // English keeps its own comma-free day too
    expect(await say(page, 'en', `_fmtD(new Date('2099-02-05T12:00:00Z'),{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})`)).toBe('Thu 5 Feb');
  });
});
