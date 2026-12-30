import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// What a first-timer asks, answered before the booking (the owner's picks of 2026-12-30: 15, 16, 22, 91).
// 1. Account > Help ships the website's "Rides & bookings" answers word for word: the price, paying at the booth, who each
//    session is for, the minimum age, where we meet with its maps, what to bring, lockers, access, the store. An https
//    address in an answer reads as a link (a map as "Map", a WhatsApp chat as its number).
// 2. "What if the weather is bad?" and, from May to October, "Is it too hot to ride?" are asked in Help and under More on a
//    ride held in the open only once staff have written the answer (site_content xp.general.weather / xp.general.heat).
// 3. The AlUla trip's step and ticket carry its plan (Day 1, Day 2, Day 3, Included, Bring) once staff have written it
//    (xp.alula.day1 ... bring): with nothing written there is no box.
// Every answer, name and plan here is invented; all Supabase traffic is stubbed and the clock is fixed.

type Row = { key: string; value: unknown };
const bi = (en: string, ar: string) => ({ en, ar });
const WX: Row = { key: 'xp.general.weather', value: bi('Spec answer about the weather.', 'جواب تجريبي عن الطقس.') };
const HEAT: Row = { key: 'xp.general.heat', value: bi('Spec answer about the heat.', 'جواب تجريبي عن الحر.') };
const JULY = '2026-07-10T14:30:00Z', DEC = '2026-12-25T14:30:00Z';
const QS = ['How do I book?', 'How much does it cost, and what is included?', 'How do I pay?', 'Who is each session for?', 'What is the minimum age?', 'Where do we meet?', 'What should I bring?', 'Do I need my own helmet?', 'Can I reserve a locker?', 'Can I cancel my booking?', 'What if I need help during a ride?', 'I left something behind.', 'What accessibility help is there?', 'Where is the store, and when is it open?'];

async function help(page: Page, at: string, rows: Row[] = [], fx: Fixtures = {}) {
  await page.clock.setFixedTime(new Date(at));
  await stubSupabase(page, { sessions: [], queue_entries: [], 'rpc:my_bookings': [], site_content: rows, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto('/account/help');
  await waitForSb(page);
  await expect(page.locator('#rh-help .rh-q').first()).toBeVisible();
}
const qs = (page: Page) => page.locator('#rh-help .rh-q summary');
const ans = (page: Page, q: string) => page.locator('#rh-help .rh-q').filter({ has: page.locator('summary', { hasText: q }) }).locator('p');

test.describe('@customer:account Help answers a first-timer', () => {
  test('the list answers price, paying, who, age, where, what to bring and lockers, and asks nothing about the weather by itself', async ({ page }) => {
    await help(page, JULY);
    await expect(qs(page)).toHaveText(QS);
    // the Friday Ride and the Blood Donation event show no price, so the answer speaks of a paid experience only
    await qs(page).nth(1).click();
    await expect(ans(page, 'How much does it cost, and what is included?')).toHaveText(/^A paid experience shows its price before you book\. On Open Sports Day /);
    await qs(page).nth(2).click();
    await expect(ans(page, 'How do I pay?')).toContainText('At the booth when you arrive, by card or cash.');
    await qs(page).nth(4).click();
    await expect(ans(page, 'What is the minimum age?')).toContainText('at least 5 years old');
    // a locker is added when booking: this app's ticket has no way to add one later
    await qs(page).nth(8).click();
    await expect(ans(page, 'Can I reserve a locker?')).toHaveText('Yes, on evenings that have lockers: add one when you book. Our team keeps the key and opens the locker for you. Collect everything the same evening.');
    expect(await page.evaluate(`RH_QA.flatMap(x=>[...x.q,...x.a]).some(x=>/weather|rain|parking|late\\b/i.test(x))`)).toBe(false);
  });

  test('an address in an answer is a link: a map reads Map, a WhatsApp chat its number, and the lines stay apart', async ({ page }) => {
    await help(page, DEC);
    await qs(page).nth(5).click();
    const meet = ans(page, 'Where do we meet?'), maps = meet.locator('a');
    await expect(maps).toHaveText(['Map', 'Map']);
    await expect(maps.first()).toHaveAttribute('href', /^https:\/\/maps\.app\.goo\.gl\/\w+$/);
    await expect(maps.first()).toHaveAttribute('target', '_blank');
    await expect(maps.first()).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(meet).not.toContainText('https://');
    await expect(meet).toHaveCSS('white-space', 'pre-line');
    await expect(meet).toContainText('Your ticket under Bookings shows where and when to meet.');
    await qs(page).nth(12).click();
    const wa = ans(page, 'What accessibility help is there?').locator('a');
    await expect(wa).toHaveText('+966 57 954 3997');
    await expect(wa).toHaveAttribute('href', 'https://wa.me/966579543997');
    await expect(wa).toHaveAttribute('dir', 'ltr');
    await qs(page).nth(3).click();
    await expect(ans(page, 'Who is each session for?').locator('.rh-lnk')).toHaveText('micromobility.sa/community/registration');
    // the sentence's own full stop is not the address's, and what staff type is never markup
    expect(await page.evaluate(`_rhAns('Go to https://example.com/a. <b>Then</b> (https://example.com/b/).')`)).toBe('Go to <a href="https://example.com/a" target="_blank" rel="noopener noreferrer" dir="ltr">example.com/a</a>. &lt;b&gt;Then&lt;/b&gt; (<a href="https://example.com/b/" target="_blank" rel="noopener noreferrer" dir="ltr">example.com/b</a>).');
    // in Arabic the map's word is Arabic and the number still reads left to right
    await page.evaluate(`setLang('ar');_rhPage()`);
    await qs(page).nth(5).click();
    await expect(page.locator('#rh-help .rh-q').nth(5).locator('p a')).toHaveText(['الخريطة', 'الخريطة']);
  });

  // In Arabic both links end their line with the same word, one under the other: the second one's tap area lay over the
  // first word, and a tap on the circuit's map opened the Saturday start's.
  for (const [l, w] of [['ar', 390], ['ar', 1440], ['en', 320]] as const) {
    test(`each Map link takes its own taps (${l}, ${w} px)`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 844 });
      await help(page, DEC);
      if (l !== 'en') await page.evaluate(`setLang('${l}');_rhPage()`);
      await qs(page).nth(5).click();
      const p = page.locator('#rh-help .rh-q').nth(5).locator('p');
      await expect(p.locator('a')).toHaveCount(2);
      await p.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      const seen = await p.evaluate((el) => {
        const as = [...el.querySelectorAll('a')], b = as.map((a) => a.getBoundingClientRect());
        const wrong = as.map((a) => {
          const g = document.createRange(); g.selectNodeContents(a);
          const t = g.getBoundingClientRect(); let n = 0;
          for (const x of [0.1, 0.5, 0.9]) for (const y of [0.1, 0.3, 0.5, 0.7, 0.9]) if (document.elementFromPoint(t.left + t.width * x, t.top + t.height * y) !== a) n++;
          return n;
        });
        return { wrong, apart: b[0].bottom <= b[1].top + 0.5 || b[0].right <= b[1].left || b[1].right <= b[0].left, high: b.every((x) => x.height >= 43.5) };
      });
      expect(seen).toEqual({ wrong: [0, 0], apart: true, high: true });
    });
  }

  test("the community application opens as the app's own Apply does, with the language and the sign-in", async ({ page }) => {
    const CODE = 'a1b2c3d4'.repeat(6);
    await help(page, DEC, [], { 'rpc:customer_handoff_create': CODE });
    await page.route(/^https:\/\/micromobility\.sa\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>Spec form</p>' }));
    await page.evaluate(`setLang('ur');_rhPage()`);
    await qs(page).nth(3).click();
    const b = page.locator('#rh-help .rh-q').nth(3).locator('p .rh-lnk');
    await expect(b).toHaveText('micromobility.sa/community/registration');
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await b.click();
    await page.waitForURL(`https://micromobility.sa/community/registration?lang=ur&code=${CODE}`);
  });

  test('the accessibility answer says the text size of the iPhone only, and names the rows as Account does', async ({ page }) => {
    await help(page, DEC);
    const said = await page.evaluate(`(async()=>{const a=RH_QA[12].a,rows={};for(const c of ['de','id','ja','ru','zh'])rows[c]=(await fetch('/i18n/rows/'+c+'.json').then(r=>r.json()))[a[0]];
      const all={...Object.fromEntries(RH_LANGS.slice(0,11).map((c,i)=>[c,a[i]])),...rows},out=[];
      for(const c of Object.keys(all)){const w=c==='en'?LANG.en:await fetch((c==='ar'?'/lang/':'/i18n/')+c+'.json').then(r=>r.json());
        if(!all[c].includes('iPhone'))out.push(c+' iPhone');for(const k of ['accPgRiding','harTitle'])if(!all[c].includes(w[k]))out.push(c+' '+k);}
      return {n:Object.keys(all).length,out};})()`);
    expect(said).toEqual({ n: 16, out: [] });
  });

  test('the weather questions are asked once staff have answered: bad weather all year, the heat from May to October', async ({ page }) => {
    await help(page, JULY, [WX, HEAT]);
    await expect(qs(page)).toHaveText([...QS, 'What if the weather is bad?', 'Is it too hot to ride?']);
    await qs(page).nth(14).click();
    await expect(ans(page, 'What if the weather is bad?')).toHaveText('Spec answer about the weather.');
    // Arabic: staff's Arabic under the Arabic question
    await page.evaluate(`setLang('ar');_rhPage()`);
    await expect(qs(page).nth(14)).toHaveText('ماذا لو كان الطقس سيئًا؟');
    await expect(page.locator('#rh-help .rh-q').nth(14).locator('p')).toHaveText('جواب تجريبي عن الطقس.');
    await expect(qs(page).nth(15)).toHaveText('هل الجو حار جدًا للركوب؟');
    // a language staff did not write: their English pair, never a French question over an English answer
    await page.evaluate(`setLang('fr');_rhPage()`);
    await expect(qs(page).nth(14)).toHaveText('What if the weather is bad?');
    await expect(qs(page).nth(13)).toHaveText('Où se trouve le magasin et quand est-il ouvert ?');
  });

  test('in December the heat is not asked, an empty answer asks nothing, and a question staff already list is asked once', async ({ page }) => {
    await help(page, DEC, [WX, HEAT]);
    await expect(qs(page)).toHaveText([...QS, 'What if the weather is bad?']);
    // heat alone, out of its months: nothing; an answer of spaces: nothing
    await page.evaluate(`S._rhQ.wx={weather:{en:'  ',ar:''},heat:{en:'Spec',ar:''}};_rhQaPaint()`);
    await expect(qs(page)).toHaveText(QS);
    // staff's own list asks it already
    const saved = [{ q: bi('What if the weather is bad?', 'ماذا لو كان الطقس سيئًا؟'), a: bi('Spec: staff wrote this one in the list.', 'تجربة') }];
    await page.evaluate(`S._rhQ.list=${JSON.stringify(saved)};S._rhQ.wx={weather:{en:'Spec answer about the weather.',ar:''}};_rhQaPaint()`);
    await expect(qs(page)).toHaveText(['What if the weather is bad?']);
    await qs(page).first().click();
    await expect(page.locator('#rh-help .rh-q p')).toHaveText('Spec: staff wrote this one in the list.');
  });

  test('every answer is in sixteen languages, with Latin digits and no emoji', async ({ page }) => {
    await help(page, DEC);
    expect(await page.evaluate(`['qWx','qHeat','map'].every(k=>RH_T[k].length===11&&RH_T[k].every(x=>x.trim()))`)).toBe(true);
    const rows = await page.evaluate(`fetch('/i18n/rows/ja.json').then(r=>r.json())`) as Record<string, string>;
    const en = await page.evaluate(`[...RH_QA.flatMap(x=>[x.q[0],x.a[0]]),RH_T.qWx[0],RH_T.qHeat[0],RH_T.map[0]]`) as string[];
    expect(en.filter((x) => !rows[x])).toEqual([]);
    expect(await page.evaluate(`RH_QA.flatMap(x=>[...x.q,...x.a]).every(x=>!/[\\u0660-\\u0669\\u06F0-\\u06F9\\u0966-\\u096F\\u09E6-\\u09EF]/.test(x)&&!/\\p{Extended_Pictographic}/u.test(x)&&!x.includes('!'))`)).toBe(true);
  });
});

// ── A ride's More ───────────────────────────────────────────────────────────
const base = (id: string, day: string, o: Record<string, unknown>) => ({ id, session_date: id.slice(0, 10), day, status: 'open', capacity: 40, spots: 40, created_at: 1, ...o });
const jcc = (id: string, day: string) => base(id, day, { location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":12}' });
const swim = (id: string) => base(id, 'Monday', { event_kind: 'community', ride_kind: 'swim', needs_approval: true, hide_queue: true, paid_ride: false, title: 'Triathlon Pool Session', bike_slots: '{"_time":"18:00 - 19:30"}' });
async function ride(page: Page, at: string, sessions: unknown[], rows: Row[], lang = 'en') {
  await page.addInitScript((l) => {
    if (!localStorage.getItem('cq_lang')) { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }
    (window as unknown as Record<string, unknown>).__noRateGate = true;
  }, lang);
  await page.clock.setFixedTime(new Date(at));
  await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, bikes: [], queue_entries: [], 'rpc:community_member': true, 'rpc:xp_kind_ratings': [], site_content: rows });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175, gender: 'male' });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`allSessions().length>0`);
}
const dates = (page: Page, ev: string, kind = '') => page.evaluate(`S.selEvent='${ev}';S.regKind=${kind ? `'${kind}'` : 'null'};goCustomer('register')`);
const own = ['Do I need my own bike?', 'How far do we ride?', 'Can I book for other people?'];

test.describe('@customer:reserve a ride answers the weather', () => {
  test('a circuit night asks nothing about the weather until staff answer, then says it after its own answers', async ({ page }) => {
    await ride(page, DEC, [jcc('2026-12-27', 'Sunday'), jcc('2026-12-29', 'Tuesday')], []);
    await dates(page, 'jcc');
    await page.locator('#rd-more').click();
    await expect(page.locator('.rd-qa dt')).toHaveText(own);
    await page.evaluate(`_rdTx.map['xp.general.weather']={en:'Spec answer about the weather.',ar:'جواب تجريبي عن الطقس.'};_rdTx.map['xp.general.heat']={en:'Spec answer about the heat.',ar:''};_rdFill()`);
    await expect(page.locator('.rd-qa dt')).toHaveText([...own, 'What if the weather is bad?']); // December: the heat is not asked
    await expect(page.locator('.rd-qa dd').last()).toHaveText('Spec answer about the weather.');
  });

  test('from May to October the heat is asked too, by the soonest date listed; Arabic reads staff\'s Arabic', async ({ page }) => {
    await ride(page, JULY, [jcc('2026-07-12', 'Sunday'), jcc('2026-07-14', 'Tuesday')], [WX, HEAT], 'ar');
    await dates(page, 'jcc');
    await page.locator('#rd-more').click();
    await expect(page.locator('.rd-qa dt')).toHaveCount(5);
    await expect(page.locator('.rd-qa dt').nth(3)).toHaveText('ماذا لو كان الطقس سيئًا؟');
    await expect(page.locator('.rd-qa dd').nth(3)).toHaveText('جواب تجريبي عن الطقس.');
    await expect(page.locator('.rd-qa dt').nth(4)).toHaveText('هل الجو حار جدًا للركوب؟');
    expect(await page.evaluate(`[_rdWx('jcc',[{id:'2026-10-31'},{id:'2026-11-02'}]).length,_rdWx('jcc',[{id:'2026-11-02'}]).length,_rdWx('fri',[{id:'2026-05-01'}]).length,_rdWx('swim',[{id:'2026-07-12'}]).length,_rdWx('t100r',[{id:'2026-07-12'}]).length]`)).toEqual([2, 1, 2, 0, 0]);
  });

  test('a pool session is not held on the road: no weather question', async ({ page }) => {
    await ride(page, JULY, [swim('2026-07-13-sw')], [WX, HEAT]);
    await dates(page, 'community', 'swim');
    await page.locator('#rd-more').click();
    await expect(page.locator('.rd-qa dt').first()).toBeVisible();
    await expect(page.locator('.rd-qa')).not.toContainText('weather');
    await expect(page.locator('.rd-qa')).not.toContainText('too hot');
  });
});

// ── The AlUla trip's plan ───────────────────────────────────────────────────
const AL = '2099-01-21-al';
const trip = (x: Record<string, unknown> = {}) => ({
  id: AL, session_date: '2099-01-21', day: 'Wednesday', status: 'open', capacity: 20, created_at: 1,
  event_kind: 'community', ride_kind: 'alula', needs_approval: true, hide_queue: true, spots: 20, open_to_all: false,
  paid_ride: true, price: 900, location: 'AlUla', gender_only: 'male', title: 'AlUla Trail Race Trip', title_ar: 'رحلة سباق درب العلا',
  bike_slots: '{"_time":"15:00 - 15:00","_out":"2099-01-23"}', ...x,
});
const booked = { id: 'q1ab2c3d', session_id: AL, session_day: 'Wednesday', session_date: '2099-01-21', queue_num: 3, name: 'Omar Haddad', phone: '+966500000001', type_preference: 'None', size: '', status: 'waiting', paid: false, price: 900, approval: 'pending', registered_at: '2099-01-02T10:00:00Z', customer_id: 'c1', race_reg: null, al_race: '23', villa: null };
const PLAN: Row[] = [
  { key: 'xp.alula.day1', value: bi('Spec: travel and check-in.', 'تجربة: السفر وتسجيل الوصول.') },
  { key: 'xp.alula.day2', value: bi('Spec: race day.\nSpec: dinner together.', 'تجربة: يوم السباق.') },
  { key: 'xp.alula.day3', value: bi('Spec: check-out.', 'تجربة: المغادرة.') },
  { key: 'xp.alula.included', value: [{ text: bi('Spec: the villa', 'تجربة: الفيلا') }, { text: bi('Spec: breakfast', 'تجربة: الإفطار') }, { text: bi('', '') }] },
  { key: 'xp.alula.bring', value: [{ text: bi('Spec: trail shoes', 'تجربة: حذاء الجري') }] },
  { key: 'xp.alula.steps', value: [{ text: bi('Spec: a step the trip does not show', '') }] },
];
async function alula(page: Page, rows: Row[], fx: Fixtures = {}) {
  await stubSupabase(page, { sessions: [trip()], queue_entries: [], 'rpc:community_member': true, site_content: rows, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Omar Haddad', email: 'omar@example.com', birth_date: '1995-05-05', gender: 'male' });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('goLanding()');
}
async function toStep(page: Page) {
  await page.evaluate(`selectEvent('community')`);
  await page.locator(`#tab-register #sc-${AL}`).click();
  await expect.poll(() => page.evaluate('S.selSession')).toBe(AL);
  await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
  await expect(page.locator('#al-race-wrap')).toBeVisible();
}

test.describe('@customer:alula the trip\'s plan', () => {
  test('nothing written: the step shows the stay alone, with no second box', async ({ page }) => {
    await alula(page, []);
    await toStep(page);
    await expect(page.locator('.al-panel .al-know')).toHaveCount(1);
    await expect(page.locator('.al-panel .al-plan')).toHaveCount(0);
    await expect(page.locator('.al-panel')).not.toContainText('Day 1');
  });

  test('once staff write it the step says each day under its date, what is included and what to bring', async ({ page }) => {
    await alula(page, PLAN);
    await toStep(page);
    const rows = page.locator('.al-panel .al-plan .al-know-row');
    await expect(rows.locator('.al-know-k')).toHaveText(['Day 1 · 21 Jan 2099', 'Day 2 · 22 Jan 2099', 'Day 3 · 23 Jan 2099', 'Included', 'Bring']);
    await expect(rows.nth(0).locator('.al-know-v')).toHaveText('Spec: travel and check-in.');
    await expect(rows.nth(1).locator('.al-know-l')).toHaveCSS('white-space', 'pre-line');
    await expect(rows.nth(3).locator('.al-know-l')).toHaveText(['Spec: the villa', 'Spec: breakfast']);
    await expect(rows.nth(4).locator('.al-know-l')).toHaveText(['Spec: trail shoes']);
    await expect(page.locator('.al-panel')).not.toContainText('a step the trip does not show');
    // the stay's own box is as it was, above the plan
    await expect(page.locator('.al-panel .al-know').first().locator('.al-know-k')).toHaveText(['Check-in', 'Check-out', 'Villa', 'Price', 'Payment']);
    // a day past the check-out has no date; a day left empty has no row
    expect(await page.evaluate(`(()=>{const d=document.createElement('div');d.innerHTML=_alPlIn('2099-01-21','2099-01-22');return [...d.querySelectorAll('.al-know-k')].map(x=>x.textContent);})()`)).toEqual(['Day 1 · 21 Jan 2099', 'Day 2 · 22 Jan 2099', 'Day 3', 'Included', 'Bring']);
    expect(await page.evaluate(`(()=>{_alPl.map['xp.alula.day2']={en:' ',ar:''};const d=document.createElement('div');d.innerHTML=_alPlIn('2099-01-21','2099-01-23');return [...d.querySelectorAll('.al-know-k')].map(x=>x.textContent);})()`)).toEqual(['Day 1 · 21 Jan 2099', 'Day 3 · 23 Jan 2099', 'Included', 'Bring']);
    // inside a 320 px phone
    await page.setViewportSize({ width: 320, height: 640 });
    const [b, w] = await Promise.all([page.locator('.al-panel .al-plan').boundingBox(), page.locator('.al-panel').boundingBox()]);
    expect(b && w && b.x >= w.x - 0.5 && b.x + b.width <= w.x + w.width + 0.5).toBeTruthy();
  });

  test('the ticket carries the plan too, in Arabic in staff\'s Arabic', async ({ page }) => {
    await page.addInitScript(() => { localStorage.setItem('cq_lang', 'ar'); localStorage.setItem('cq_lang_pick', '1'); });
    await alula(page, PLAN, { queue_entries: [booked], 'rpc:my_bookings': [booked] });
    await page.evaluate(`setCustTab('myrides')`);
    const plan = page.locator('#tab-myrides .ticket-card .al-plan');
    await expect(plan).toBeVisible();
    await expect(plan.locator('.al-know-k').first()).toContainText('اليوم 1');
    await expect(plan.locator('.al-know-k').nth(3)).toHaveText('مشمول');
    await expect(plan.locator('.al-know-v').first()).toHaveText('تجربة: السفر وتسجيل الوصول.');
    expect(await plan.evaluate((el) => getComputedStyle(el).direction)).toBe('rtl');
  });
});
