import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The week's figures in Analytics and Reports: This week and Last week, the opening on six figures, what changed, Last week
// on one page, who waited and never rode, and the kind of first ride that brings people back. The clock is fixed on a
// Tuesday, so last week is 20 to 26 December. Every name and number is invented.
const NOW = '2026-12-29T09:00:00Z';
type Row = Record<string, unknown>;
const sess = (id: string, date: string, o: Row = {}): Row => ({ id, day: 'Tuesday', session_date: date, capacity: 10, status: 'closed', created_at: 1, ...o });
const SESSIONS = [
  sess('w0', '2026-12-28'),
  sess('w1', '2026-12-22'), sess('w1s', '2026-12-26', { day: 'Saturday', event_kind: 'community', ride_kind: 'saturday', price: 0 }),
  sess('w2', '2026-12-15'), sess('w2s', '2026-12-19', { day: 'Saturday', event_kind: 'community', ride_kind: 'saturday', price: 0 }),
  sess('old', '2026-11-10'),
];
let n = 0;
const row = (sid: string, cust: string, o: Row = {}): Row => {
  const d = String(SESSIONS.find((s) => s.id === sid)!.session_date);
  return { id: `r${++n}`, session_id: sid, session_date: d, session_day: 'Tuesday', customer_id: cust, name: `Rider ${cust}`, status: 'done', paid: true, price: 50,
    type_preference: 'Hybrid', height: 168, queue_num: n, registered_at: `${d}T10:00:00Z`, checked_in_at: `${d}T15:00:00Z`, ...o };
};
const ROWS = [
  row('w0', 'a'),
  // last week's circuit night: five rides (one of them owes), two who did not come, two left waiting
  row('w1', 'a', { rating_exp: 9 }), row('w1', 'b', { rating_exp: 4 }), row('w1', 'c'), row('w1', 'd'), row('w1', 'e', { paid: false, price: 75 }),
  row('w1', 'f', { status: 'noshow', paid: false, checked_in_at: null }), row('w1', 'g', { status: 'noshow', paid: false, checked_in_at: null }),
  row('w1', 'h', { status: 'waitlist', paid: false, checked_in_at: null }), row('w1', 'i', { status: 'waitlist', paid: false, checked_in_at: null, type_preference: 'Road', height: 182, price: 95 }),
  row('w1s', 'b', { price: 0 }), row('w1s', 'j', { price: 0 }),
  // the week before
  row('w2', 'a', { rating_exp: 10 }), row('w2', 'k'), row('w2', 'l', { status: 'waiting', paid: false, checked_in_at: null }),
  row('w2s', 'k', { price: 0 }),
  row('old', 'a'), row('old', 'h', { status: 'waitlist', paid: false, checked_in_at: null }),
];
async function boot(page: Page, o: { role?: string; lang?: string; setup?: string } = {}) {
  await page.clock.setFixedTime(new Date(NOW));
  await stubSupabase(page, {});
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(([ss, rows, o]) => {
    const g = (x: string) => (0, eval)(x);
    const S = g('S'), fromDB = g('entryFromDB');
    S.staffRole = o.role || 'admin';
    S.sessions = ss; S.cashSales = [{ id: 'c1', receipt_id: 'c1', session_id: 'w1', name: 'Water', category: 'Drinks', qty: 2, price: 5, pay: 'paid', created_at: '2026-12-22T16:00:00Z' }];
    S.customers = [...'abcdefghijkl'].map((id) => ({ id, name: `Rider ${id}`, created_at: '2026-11-01T10:00:00Z' })); S.riders = []; S.ridersLoaded = true;
    S.queue = rows.map((r) => fromDB(r));
  }, [SESSIONS, ROWS, o] as const);
  if (o.lang) await page.evaluate(`setLang(${JSON.stringify(o.lang)})`);
  if (o.setup) await page.evaluate(o.setup);
}
const tab = (page: Page) => page.locator('#tab-analytics');

test.describe('@staff:analytics This week and Last week', () => {
  test('Sunday to Saturday, set against the week before', async ({ page }) => {
    await boot(page, { setup: `S.analyticsRange='all';S.anView='ridership';setStaffTab('analytics')` });
    const pill = (l: string) => tab(page).locator('.an-range-bar .filter-pill', { hasText: l });
    const count = tab(page).locator('.an-range-bar .result-count');
    await pill('Last week').click();
    await expect(pill('Last week')).toHaveAttribute('aria-pressed', 'true');
    await expect(count).toHaveText('2 sessions held · 7 rides');
    const rides = tab(page).locator('.analytics-kpi-label', { hasText: 'Number of rides' }).locator('.an-delta').first();
    await expect(rides).toHaveText('▲ +133%'); // 7 against 3
    expect(await page.evaluate(`_anRangeSessions().map(s=>s.id)`)).toEqual(['w1', 'w1s']); // the Sunday to the Saturday, both in
    await pill('This week').click();
    await expect(count).toHaveText('1 sessions held · 1 rides');
    expect(await page.evaluate(`_anWk(0).concat(_anWk(1))`)).toEqual(['2026-12-27', '2027-01-02', '2026-12-20', '2026-12-26']);
  });

  test('in Arabic', async ({ page }) => {
    await boot(page, { lang: 'ar', setup: `setStaffTab('analytics')` });
    await expect(tab(page).locator('.an-range-bar .filter-pill', { hasText: 'الأسبوع الماضي' })).toBeVisible();
  });
});

test.describe('@staff:analytics the opening on six figures', () => {
  const fig = (page: Page, k: string) => tab(page).locator(`.an6-fig[data-fig="${k}"]`);
  test('last week, each figure as its own view counts it, with the change since the week before', async ({ page }) => {
    await boot(page, { setup: `setStaffTab('analytics')` });
    await expect(tab(page).locator('.an-range-bar .filter-pill.active')).toHaveText('Last week');
    await expect(fig(page, 'rides')).toContainText('7');
    await expect(fig(page, 'rides').locator('em')).toHaveText('+4 on the week before');
    await expect(fig(page, 'money').locator('strong')).toHaveText('SAR 210'); // four paid rides and two waters
    await expect(fig(page, 'nsr').locator('strong')).toHaveText('22%'); // 2 of 9
    await expect(fig(page, 'nsr').locator('em')).toHaveText('+22 points');
    await expect(fig(page, 'nsr').locator('em')).toHaveClass(/dn/); // more people away is not the better way
    await expect(fig(page, 'rating').locator('strong')).toHaveText('6.5');
    // the same figures as the Dashboard's money in, and the tiles of the other views
    const same = await page.evaluate(`(()=>{const f=_anFigOf(_anRangeSessions()).v,ids=_anRangeSessions().map(s=>s.id);return[f.money===_moneyIn(ids),f.rides===getQueue().filter(e=>ids.includes(e.sessionId)&&_isRide(e)).length,f.occ===_anYOcc(_anRangeSessions()).pct];})()`);
    expect(same).toEqual([true, true, true]);
    const tile = (l: string) => tab(page).locator('.analytics-kpi-card:visible', { has: page.locator('.analytics-kpi-label', { hasText: l }) }).locator('.analytics-kpi-value').first();
    await page.evaluate(`setAnView('operations')`);
    await expect(tile('No-show rate')).toHaveText('22%');
    await expect(tile('occupancy')).toHaveText(await page.evaluate(`_anFigOf(_anRangeSessions()).v.occ+'%'`) as string);
    await page.evaluate(`setAnView('ratings')`);
    await expect(tile('Avg rating')).toContainText('6.5');
  });

  test('a figure opens the list it counted', async ({ page }) => {
    await boot(page, { setup: `setStaffTab('analytics')` });
    await fig(page, 'nsr').click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toContainText('Did not come: 22%');
    await expect(dlg.locator('.an-ls-row')).toHaveCount(2);
    await dlg.locator('.x-close').click();
    await fig(page, 'first').click();
    // b, c, d, e and j rode for the first time last week; a had ridden before
    await expect(page.getByRole('dialog').locator('.an-ls-row')).toHaveCount(5);
  });

  test('all views stand behind one button, and nothing the overview held is lost', async ({ page }) => {
    await boot(page, { setup: `setStaffTab('analytics')` });
    const nav = tab(page).locator('.an-subnav');
    await expect(nav).toBeHidden();
    await tab(page).locator('.an-views-btn:visible').click();
    await expect(nav).toBeVisible();
    await expect(nav.locator('.an-nav-btn')).not.toHaveCount(0);
    await nav.locator('[data-anview="highlights"]').click();
    await expect(nav).toBeHidden();
    await expect(tab(page).locator('.insights-grid')).toBeVisible();
    await expect(tab(page).locator('.an-prod-card')).toBeVisible();
    await expect(tab(page).locator('.analytics-highlight-row')).toBeVisible();
    await expect(page).toHaveURL(/\/analytics\/highlights$/);
    await tab(page).locator('.an-views-row').getByRole('button', { name: 'Overview' }).click();
    await expect(tab(page).locator('.an6-figs')).toBeVisible();
  });

  test('a question opens the view that answers it', async ({ page }) => {
    await boot(page, { setup: `setStaffTab('analytics')` });
    await tab(page).getByRole('button', { name: 'Which nights were half empty?' }).click();
    expect(await page.evaluate(`[S.anView,S.analyticsTrendSort,S.analyticsTrendDir]`)).toEqual(['operations', 'occupancy', 1]);
    await expect(tab(page).locator('#an-perf')).toBeInViewport();
  });

  test('a view saved while All was the opening still reads All', async ({ page }) => {
    await boot(page, { setup: `setStaffTab('analytics')` });
    expect(await page.evaluate(`[_svSlim('analytics',{analyticsRange:'lastweek'}),_svSlim('analytics',{analyticsRange:'all'}),_svDef('analytics','analyticsRange','x')]`)).toEqual([{ analyticsRange: 'lastweek' }, {}, 'all']);
  });
});

test.describe('@staff:analytics what changed', () => {
  const many = (o: string) => `(()=>{const mk=(sid,n,no)=>Array.from({length:n},(_,i)=>entryFromDB({id:sid+i,session_id:sid,session_date:_sessGet(sid).session_date,customer_id:sid+'c'+i,name:'Rider',status:i<no?'noshow':'done',paid:i>=no,price:0,type_preference:'Hybrid',queue_num:i,registered_at:'2026-12-01T10:00:00Z'}));S.queue=[${o}];setStaffTab('analytics');})()`;
  test('only what moved, the largest first, each line with its list', async ({ page }) => {
    await boot(page, { setup: many(`...mk('w1s',20,6),...mk('w2s',20,2),...mk('w1',20,2),...mk('w2',20,2)`) });
    const lines = tab(page).locator('.an6-find .dash-row');
    await expect(lines.first()).toHaveText(/^Saturday ride: Did not come went from 10% to 30%/);
    await expect(tab(page).locator('.an6-find')).not.toContainText('Circuit nights'); // it did not move
    await lines.first().click();
    await expect(page.getByRole('dialog').locator('.an-ls-row')).toHaveCount(6);
  });

  test('nothing moved, or too few riders to say: no list at all', async ({ page }) => {
    await boot(page, { setup: many(`...mk('w1',6,3),...mk('w2',6,0)`) });
    await expect(tab(page).locator('.an6-figs')).toBeVisible();
    await expect(tab(page).locator('.an6-find')).toHaveCount(0);
  });

  test('in Arabic', async ({ page }) => {
    await boot(page, { lang: 'ar', setup: many(`...mk('w1s',20,6),...mk('w2s',20,2)`) });
    await expect(tab(page).locator('.an6-find .dash-row').first()).toContainText('من 10% إلى 30%');
  });
});

test.describe('@staff:analytics Last week on one page', () => {
  const open = async (page: Page, o: Parameters<typeof boot>[1] = {}) => {
    await boot(page, { ...o, setup: (o.setup || '') + `;S._caApps=[{id:'x',status:'pending'},{id:'y',status:'approved'}];setStaffTab('analytics')` });
    await tab(page).locator('.an6-qs .dash-row').first().click();
  };
  const cell = (page: Page, kind: string, fig: string) => tab(page).locator(`.an-wk tr[data-kind="${kind}"] td[data-fig="${fig}"]`);
  test('by kind of ride, beside the week before, and the figures are the site\'s own', async ({ page }) => {
    await open(page);
    await expect(page).toHaveURL(/\/analytics\/last-week$/);
    await expect(tab(page).locator('.an-range-bar')).toBeHidden();
    await expect(cell(page, 'jcc', 'rides')).toHaveText('5+3');
    await expect(cell(page, 'sat', 'rides')).toHaveText('2+1');
    await expect(cell(page, 'all', 'rides')).toHaveText('7+4');
    await expect(cell(page, 'all', 'money')).toContainText('SAR 210');
    await expect(cell(page, 'jcc', 'nsr')).toContainText('29%'); // 2 of 7
    // the By product table of Highlights says the same of the same week
    const same = await page.evaluate(`(()=>{const d=document.createElement('div');d.innerHTML=_anYProductHtml(_anSessIn('2026-12-20','2026-12-26'));const c=[...d.querySelectorAll('tr[data-kind="jcc"] td')].map(x=>x.textContent);const f=_anFigOf(_anSessIn('2026-12-20','2026-12-26','jcc')).v;return[c[2]===String(f.rides),c[3].endsWith(f.occ+'%'),c[4]===f.nsr+'%'];})()`);
    expect(same).toEqual([true, true, true]);
    await cell(page, 'jcc', 'nsr').getByRole('button').click();
    await expect(page.getByRole('dialog').locator('.an-ls-row')).toHaveCount(2);
  });

  test('what is still open, each with its list', async ({ page }) => {
    await open(page);
    const o = (k: string) => tab(page).locator(`.an-wk-open [data-open="${k}"]`);
    await expect(o('owe')).toContainText('1 · SAR 75');
    await expect(o('apps')).toContainText('1');
    await expect(o('low')).toContainText('1');
    await expect(o('co')).toHaveCount(0); // everybody of last week is checked out
    await o('low').click();
    await expect(page.getByRole('dialog')).toContainText('4 / 10');
    await page.getByRole('dialog').locator('.x-close').click();
    await tab(page).locator('#an-wk-prev').click();
    await expect(cell(page, 'all', 'rides')).toContainText('3');
    await o('co').click(); // the week before has a rider still waiting in its list
    await expect(page.getByRole('dialog').locator('.an-ls-row')).toHaveCount(1);
  });

  test('in Arabic, and without the sections an account cannot open', async ({ page }) => {
    await open(page, { lang: 'ar' });
    await expect(tab(page).locator('#an-wk-host')).toContainText('الأسبوع الماضي');
    await page.evaluate(`window._deskTabOk=x=>x==='analytics';_anWkPaint()`);
    await expect(tab(page).locator('.an-wk-open [data-open="apps"]')).toHaveCount(0);
  });
});

test.describe('@staff:analytics Waited and never rode', () => {
  test('by night and bike type, the sizes, the fares and the month', async ({ page }) => {
    await boot(page, { setup: `setStaffTab('analytics')` });
    await tab(page).getByRole('button', { name: 'Which bikes were missing?' }).click();
    await expect(page).toHaveURL(/\/analytics\/waited$/);
    const host = tab(page).locator('#an-wt-host');
    await expect(host.locator('.an-wt tbody tr')).toHaveCount(2); // one night and the month
    await expect(host.locator('.an-wt tr[data-sid="w1"] td')).toHaveText([/22/, '2', '1', '1', 'SAR 145', '2']);
    await expect(host.locator('.an-wt-figs')).toContainText('Hybrid S · 1');
    await expect(host.locator('.an-wt-sz tr[data-type="Road"]')).toContainText('1');
    await host.locator('.an-wt tr[data-sid="w1"]').getByRole('button').first().click();
    await expect(page.getByRole('dialog').locator('.an-ls-row')).toHaveCount(2);
    await expect(page.getByRole('dialog')).toContainText('Road L');
    await page.getByRole('dialog').locator('.x-close').click();
    await host.locator('#an-wt-prev').click();
    await expect(host.locator('.an-wt tr[data-sid="old"]')).toHaveCount(1);
    await expect(host.locator('h2')).toContainText('November 2026');
  });

  test('not a night to come, an own bike, nor a rider who rode after all', async ({ page }) => {
    await boot(page, { lang: 'ar', setup: `S.queue.forEach(e=>{if(e.sessionId==='w1'&&e.status==='waitlist'){if(e.customerId==='h')e.typePreference='Own';else{e.customerId='a';e.name='Rider a';}}});S.queue=[...S.queue];S.anView='waited';setStaffTab('analytics')` });
    await expect(tab(page).locator('#an-wt-host')).toContainText('لم يبقَ أحد في الانتظار');
  });
});

test.describe('@staff:analytics Which first ride brings people back', () => {
  test('by the kind of the first ride, adding up to the figures above it', async ({ page }) => {
    await boot(page, { setup: `
      S.sessions=[...S.sessions,{id:'j1',day:'Tuesday',session_date:'2026-07-07',capacity:10,status:'closed',created_at:1},{id:'j2',day:'Saturday',session_date:'2026-07-25',event_kind:'community',ride_kind:'saturday',capacity:10,status:'closed',created_at:1},{id:'j3',day:'Tuesday',session_date:'2026-09-15',capacity:10,status:'closed',created_at:1}];
      (()=>{const mk=(c,sid,d)=>entryFromDB({id:c+sid,session_id:sid,session_date:d,customer_id:c,name:c,status:'done',paid:true,price:50,type_preference:'Hybrid',queue_num:1,registered_at:d+'T10:00:00Z',checked_in_at:d+'T15:00:00Z'});
        S.queue=[mk('p','j1','2026-07-07'),mk('p','j2','2026-07-25'),mk('q','j1','2026-07-07'),mk('q','j3','2026-09-15'),mk('r','j1','2026-07-07'),mk('s','j2','2026-07-25'),mk('u','w1','2026-12-22')];})();
      setStaffTab('analytics')` });
    await tab(page).getByRole('button', { name: 'Who came for the first time, and who came back?' }).click();
    const rowOf = (k: string) => tab(page).locator(`#an-first-back tr[data-kind="${k}"] td`);
    // four first rode at a circuit night: one is a week old and not counted yet, one was back in 30 days, two in 90
    await expect(rowOf('jcc')).toHaveText(['Circuit nights', '4', '33% 1 / 3', '67% 2 / 3', /Circuit nights 1.*Saturday ride 1|Saturday ride 1.*Circuit nights 1/]);
    await expect(rowOf('sat')).toHaveText(['Saturday ride', '1', '0% 0 / 1', '0% 0 / 1', '—']);
    const sums = await page.evaluate(`(()=>{const q=getQueue().filter(_isRide),a=_anRetentionCurve(q),b=Object.values(_anFirstBack(q));return[30,90].map(w=>[a[w].returned,a[w].eligible,b.reduce((s,o)=>s+o[w][0],0),b.reduce((s,o)=>s+o[w][1],0)]);})()`) as number[][];
    sums.forEach(([r, e, r2, e2]) => { expect(r2).toBe(r); expect(e2).toBe(e); });
  });
});
