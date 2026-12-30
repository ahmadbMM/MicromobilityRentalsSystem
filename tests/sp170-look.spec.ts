import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The owner's picks of 30 December 2026 for how the staff site looks: 131-138, 143 and 144.
// Invented people only; the clock stands on the evening of the one session.

type Row = Record<string, unknown>;
const DAY = '2099-05-05';
const N = 24;
const ids = Array.from({ length: N }, (_, i) => i + 1);
const at = (i: number) => new Date(Date.UTC(2099, 3, i, 9, 30)).toISOString();
const FX: Row = {
  sessions: [{ id: DAY, session_date: DAY, day: 'Tuesday', status: 'open', capacity: 30, created_at: 1, bike_slots: JSON.stringify({ Road: 30, _time: '18:00 - 22:00' }) }],
  customers: ids.map((i) => ({ id: `c${i}`, name: `Rider Number${i}`, phone: `05500000${String(i).padStart(2, '0')}`, height: 170 })),
  queue_entries: ids.map((i) => ({ id: `q${i}`, session_id: DAY, session_day: 'Tuesday', session_date: DAY, queue_num: i, name: `Rider Number${i}`, phone: `05500000${String(i).padStart(2, '0')}`,
    customer_id: `c${i}`, type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 75, registered_at: `${DAY}T10:00:00Z` })),
  bikes: [{ id: 'b1', name: 'R-11', type: 'Road', size: 'M', status: 'available', colors: ['#111111'], color_names: ['Black'], bike_number: 11 }],
  workshop_jobs: ids.slice(0, 8).map((i) => ({ id: 100 + i, created_at: at(i), customer_id: null, name: `Rider Number${i}`, phone: `+9665500000${String(i).padStart(2, '0')}`, email: null, service: 'full-service',
    service_label: 'Full service', price_quoted: 409, parts: [], lane: 'dropoff', pickup_address: null, preferred_date: '2099-05-06', preferred_time: '17:00', bike: 'Road bike', notes: 'Brakes squeal', lang: 'en',
    status: 'new', scheduled_for: null, price_final: null, staff_notes: null, updated_at: at(i), updated_by: 'website' })),
  workshop_job_events: [],
  staff_options: [],
};
async function open(page: Page, o: { w?: number; h?: number; at?: string; lang?: string; fx?: Row } = {}) {
  await page.setViewportSize({ width: o.w ?? 390, height: o.h ?? 844 });
  await page.clock.setFixedTime(new Date(o.at ?? `${DAY}T18:30:00+03:00`));
  if (o.lang) await page.addInitScript((l) => localStorage.setItem('cq_lang', l), o.lang);
  await stubSupabase(page, { ...FX, ...o.fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded===true&&getCustomers().length>0`);
  await page.evaluate(`S.staffRole='admin';renderStaffTabs();_loadStaffParts()`);
}
const tab = (page: Page, t: string, js = '') => page.evaluate(`setStaffTab('${t}');${js}`);
const wide = (page: Page) => page.evaluate(`document.documentElement.scrollWidth-innerWidth`);

test.describe('@staff:shell one line of tools on a phone', () => {
  test('search, Filters and More on one line; Saved views, Select and Export behind More in that order', async ({ page }) => {
    await open(page);
    await tab(page, 'workshop');
    const more = page.locator('#tab-workshop .ltp-more:visible');
    await expect(more).toBeVisible();
    const size = () => page.evaluate(`(()=>{const m=document.querySelector('#tab-workshop .ltp-more'),f=document.querySelector('#tab-workshop .search-input');if(!m||!f)return null;const a=m.getBoundingClientRect(),b=f.getBoundingClientRect();
      return{line:Math.abs(a.top+a.height/2-b.top-b.height/2)<6,w:Math.round(a.width)>=44,h:Math.round(a.height)>=44};})()`);
    await expect.poll(size).toEqual({ line: true, w: true, h: true });
    await more.click();
    const said = (await page.locator('.row-sheet:visible').innerText()).replace(/\s+/g, ' ');
    const i = ['Saved views', 'Select', 'Export'].map((w) => said.indexOf(w));
    expect(i.every((x) => x >= 0), said).toBe(true);
    expect(i).toEqual([...i].sort((a, b) => a - b));
    expect(await wide(page)).toBe(0);
  });

  test('a saved view in use says its name on the line', async ({ page }) => {
    await open(page);
    await tab(page, 'workshop');
    await expect(page.locator('#tab-workshop .ltp-view')).toHaveCount(0);
    await page.evaluate(`_svPut('workshop',[{id:'v1',sec:'workshop',name:'Waiting for parts',desc:'',state:{f:'new'},by:'Desk',at:'2099-01-01T00:00:00Z'}]);(S._svCur=S._svCur||{}).workshop='v1';renderWorkshop()`);
    await expect(page.locator('#tab-workshop .ltp-view:visible')).toHaveText('Waiting for parts');
    expect(await wide(page)).toBe(0);
  });

  test('the tabs slide in one row, opened on the chosen one', async ({ page }) => {
    await open(page, { w: 320, h: 640 });
    await tab(page, 'history');
    await page.evaluate(`(()=>{const b=[...document.querySelectorAll('#tab-history .hist-tabs button')].pop();b.click();})()`);
    await expect.poll(() => page.evaluate(`(()=>{const r=document.querySelector('#tab-history .hist-tabs');if(!r)return 'none';const a=r.querySelector('.active,[aria-pressed="true"],[aria-selected="true"],[aria-current="page"]').getBoundingClientRect(),w=r.getBoundingClientRect(),
      tops=new Set([...r.querySelectorAll('button')].map(b=>Math.round(b.getBoundingClientRect().top)));return tops.size===1&&a.left>=w.left-1&&a.right<=w.right+1;})()`)).toBe(true);
    expect(await wide(page)).toBe(0);
  });
});

test.describe('@staff:desk a job on a phone, the roster, the desk tools', () => {
  test('a workshop job: one green button, call and WhatsApp as icons, the rest behind More, facts two a row', async ({ page }) => {
    await open(page);
    await tab(page, 'workshop');
    const acts = page.locator('#tab-workshop .job-acts').first();
    await expect(acts).toBeVisible();
    await expect(acts.locator('.btn-green, .btn-primary')).toHaveCount(1);
    await expect(acts.locator('a.ca-call')).toHaveAttribute('aria-label', 'Call');
    await expect(acts.locator('a.ca-call')).toHaveAttribute('href', /^tel:\+966/);
    await acts.locator('.job-more').click();
    await expect(page.locator('.row-sheet:visible')).toBeVisible();
    expect(await wide(page)).toBe(0);
  });

  test('Bookings folds its title and figures to one line once scrolled, and opens again at the top', async ({ page }) => {
    await open(page);
    await tab(page, 'queue', `setSfSession('${DAY}')`);
    const sec = page.locator('#tab-queue');
    await expect(sec).not.toHaveClass(/q-stuck/);
    await page.mouse.move(200, 500);
    await page.mouse.wheel(0, 900);
    await expect(sec).toHaveClass(/q-stuck/);
    const y = await page.evaluate('scrollY');
    await page.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    expect(await page.evaluate('scrollY')).toBe(y);
    await page.evaluate('scrollTo(0,0)');
    await expect(sec).not.toHaveClass(/q-stuck/);
  });

  for (const [when, clock, first] of [['before it starts', '15:00', 'ck-open-btn'], ['while it is on', '19:00', 'qcl-next'], ['once it is over', '23:30', 'ck-close-btn']] as const) {
    test(`Desk tools ${when}: what fits the hour comes first`, async ({ page }) => {
      await open(page, { at: `${DAY}T${clock}:00+03:00` });
      await tab(page, 'queue', `setSfSession('${DAY}')`);
      const o = await page.evaluate(`(()=>{_shOpen(null,'sh:queue');return{now:_qNowTools(_sessGet('${DAY}'))[0],head:(document.querySelector('.row-sheet')||{}).innerText||''}})()`) as { now: string; head: string };
      expect(o.now).toBe(first);
      expect(o.head.length).toBeGreaterThan(0);
    });
  }

  test('a type without bikes is one line with its Add, after the types that have some', async ({ page }) => {
    await open(page);
    await tab(page, 'inventory', `setInvSection('bikes')`);
    const none = page.locator('#tab-inventory .flt-none');
    await expect(none).toBeVisible();
    expect(await none.locator('button').count()).toBeGreaterThan(0);
    const y = (await none.boundingBox())!.y;
    const road = (await page.locator('#tab-inventory').getByText('R-11').first().boundingBox())!.y;
    expect(y).toBeGreaterThan(road);
  });
});

test.describe('@staff:shell counts and the log in the reader\'s language', () => {
  test('a count takes the form its number asks for, in English and in Arabic', async ({ page }) => {
    await open(page);
    const say = (k: string, n: unknown, i = 0) => page.evaluate(`_tnk(${JSON.stringify(k)},${JSON.stringify(n)},${i})`);
    expect(await say('n6sCopied', 1)).toBe(await page.evaluate(`t('n6sCopied_one')`));
    expect(await say('n6sCopied', '1,234')).toBe(await page.evaluate(`t('n6sCopied_other')`));
    expect(await say('typeRoad', 3)).toBe('Road'); // a key with no forms is said as it is
    await page.evaluate(`setLang('ar')`);
    await expect.poll(() => page.evaluate(`_tn('cntRiders',2)`)).toBe('راكبان');
    expect(await page.evaluate(`[1,3,11,100].map(n=>_tn('cntRiders',n))`)).toEqual(['راكب واحد', '3 ركاب', '11 راكبًا', '100 راكب']);
    expect(await page.evaluate(`_tnk('stoDaysN',2).replace('{0}',2)`)).toBe('المتبقي نحو يومين');
  });

  test('a line logged in English is read in Arabic, an old line stays as it was, and one kept offline keeps its parts', async ({ page }) => {
    const view = 'staff|' + JSON.stringify([['n6sCopied@0', { 0: '2' }]]);
    const row = (o: Row) => ({ id: 1, at: at(20), who: 'Desk A', device: 'd1', user_id: null, kind: null, entity: null, entity_id: null, amount: null, client_id: 'x1', view: 'staff', ...o });
    await open(page, { fx: { staff_actions: [row({ action: '2 sessions copied', view }), row({ id: 2, client_id: 'x2', action: 'An old line, as typed' })] } });
    await page.route('**/rest/v1/staff_actions**', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 503, body: '{}' }) : r.fallback()));
    const p = await page.evaluate(`(()=>{const s=_lgw(()=>_tnk('n6sCopied',2).replace('{0}',2));logAction(s);const f=S.fullLog[S.fullLog.length-1];return{s,p:f.p,l:f.label}})()`) as { s: string; p: unknown; l: string };
    expect(p.l).toBe(p.s);
    expect(p.p).toEqual([['n6sCopied@0', { 0: '2' }]]);
    // what the database did not take waits on this device with its parts
    await expect.poll(() => page.evaluate(`_saOutGet().map(x=>[x.r.action,x.r.view])`)).toEqual([['2 sessions copied', view]]);
    await page.evaluate(`setLang('ar')`);
    await tab(page, 'history', `S.histView='log';renderHistory()`);
    const log = page.locator('#tab-history');
    await expect(log).toContainText('تم نسخ جلستين');
    await expect(log).toContainText('An old line, as typed');
    await expect(log).not.toContainText('2 sessions copied');
  });

  test('words that hold a stray mark or an unknown key are said as they were stored', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(`[_lgwSay([['noSuchKey',{0:'1'}]],'Stored words'),_lgwSay(null,'Stored words'),_lgwRead('staff|{bad')]`)).toEqual(['Stored words', 'Stored words', null]);
  });
});
