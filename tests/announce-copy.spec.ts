import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The user, 2026-12-31: "besides each session card in staff website put a copy button that copies the announcement message of
// the session". One tap on Bookings' week, a phone's week and the Sessions list; the text is the announcements' own (_annOne).

const comm = { event_kind: 'community', needs_approval: true, hide_queue: true, capacity: 20, spots: 20, status: 'open', created_at: 1 };
const ride = { capacity: 50, status: 'open', created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":50,"_collect":"20:15"}' };
const sessions = [
  { id: '2099-11-15', session_date: '2099-11-15', day: 'Sunday', ...ride, status: 'closed' }, // gone by
  { id: '2099-11-17', session_date: '2099-11-17', day: 'Tuesday', ...ride },
  { id: '2099-11-18-pw', session_date: '2099-11-18', day: 'Wednesday', ...ride, event_kind: 'community', ride_kind: 'petromin', paid_ride: true },
  { id: '2099-11-18-d', session_date: '2099-11-18', day: 'Wednesday', ...ride, draft: true },
  { id: '2099-11-19-al', session_date: '2099-11-19', day: 'Thursday', ...comm, ride_kind: 'alula', gender_only: 'male', location: 'AlUla', bike_slots: '{"_time":"15:00 - 15:00"}' },
  { id: '2099-11-20-tn', session_date: '2099-11-20', day: 'Friday', ...comm, ride_kind: 'tyouth', required_tag_id: 'tag_tri_nt', bike_slots: '{"_time":"17:00 - 18:00"}' },
  { id: '2099-11-21', session_date: '2099-11-21', day: 'Saturday', ...comm, ride_kind: 'saturday', bike_slots: '{"_time":"05:45 - 06:15"}' },
];
const CLIP = `window.__cp=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async a=>{for(const i of a)window.__cp.push(await(await i.getType('text/plain')).text())},writeText:async x=>{window.__cp.push(x)}}})`;
async function boot(page: Page, width: number, tab: 'queue' | 'sessions') {
  await page.setViewportSize({ width, height: 1000 });
  await page.clock.setFixedTime(new Date('2099-11-16T12:00:00+03:00'));
  await stubSupabase(page, { sessions, queue_entries: [], bikes: [], tags: [], customer_tags: [], customers: [], site_content: [] });
  await page.addInitScript(`try{localStorage.setItem('cq_wk_open','1')}catch(e){}`);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('allSessions().length>0');
  await page.evaluate(`setStaffTab('${tab}');${tab === 'queue' ? `S.queueView='bookings';renderStaffQueue()` : ''}`);
  await page.evaluate(CLIP);
}
const cp = (page: Page, id: string) => page.locator(`[data-ann-cp="${id}"]:visible`);
const copied = (page: Page) => page.evaluate('window.__cp') as Promise<string[]>;
const shot = async (page: Page, n: string) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/${n}.png` }); };

test.describe('@staff:bookings @staff:sessions Copy announcement beside a session card', () => {
  test('the week on Bookings: under each card still to come, and it copies that session’s message', async ({ page }) => {
    await boot(page, 1440, 'queue');
    await expect(cp(page, '2099-11-17')).toHaveText('Copy announcement');
    await expect(page.locator('#sess-strip [data-ann-cp]')).toHaveCount(4); // not the night gone by, the draft or the tag's session
    await shot(page, 'week');
    await cp(page, '2099-11-17').click();
    await expect.poll(() => copied(page)).toHaveLength(1);
    await expect(page.locator('body')).toContainText('· English');
    const [en] = await copied(page);
    expect(en).toBe(await page.evaluate(`_annOne(_sessGet('2099-11-17'),'en').txt`));
    expect(en).toContain('Cycling hours: *9:00 PM – 11:00 PM*');
    expect(await page.evaluate('S.sfSession')).not.toBe('2099-11-17'); // the card beside it is not picked
    // Arabic, once the announcements' switch was left on it
    await page.evaluate(`localStorage.setItem('cq_rm_lang','ar')`);
    await cp(page, '2099-11-21').click();
    await expect.poll(() => copied(page)).toHaveLength(2);
    expect((await copied(page))[1]).toContain('وقت التجمّع');
  });

  test('the AlUla trip has its message, with both days of the stay', async ({ page }) => {
    await boot(page, 1440, 'queue');
    await cp(page, '2099-11-19-al').click();
    await expect.poll(() => copied(page)).toHaveLength(1);
    const [x] = await copied(page);
    expect(x).toContain('Check-in: *Thursday, 19th of November*\nCheck-out: *Saturday, 21st of November*');
    expect(x).not.toMatch(/3:00 PM|\{/);
  });

  // The user, 2026-12-31: "make sure to add each session's location link"
  test('every type’s message carries its session’s location link, in English and Arabic', async ({ page }) => {
    await boot(page, 1440, 'queue');
    const none = await page.evaluate(`(()=>{const out=[],own='https://maps.app.goo.gl/itsOwn1';
      for(const [k] of ANN_TYPES)for(const L of ['en','ar']){
        const sw=/^swim_/.test(k),s={id:'2099-11-20-x',session_date:'2099-11-20',status:'open',event_kind:k==='jcc'?null:'community',ride_kind:k==='jcc'?null:sw?'swim':k,gender_only:k==='swim_m'?'male':k==='swim_f'?'female':null,bike_slots:'{"_time":"17:00 - 18:00"}',meet_url:own};
        const x=_annOne(s,L).txt||'';if(!x.includes(own))out.push(k+' '+L);
      }return out})()`);
    expect(none).toEqual([]);
    const link = (id: string, extra = '{}') => page.evaluate(`_annOne({..._sessGet('${id}'),...${extra}},'en').txt`) as Promise<string>;
    expect(await link('2099-11-17')).toContain('https://maps.app.goo.gl/zJLjmiaJgfJDKQwY7');
    expect(await link('2099-11-19-al')).toContain('https://www.google.com/maps/search/?api=1&query=AlUla%2C%20Saudi%20Arabia');
    expect(await link('2099-11-21', '{meet_lat:21.5,meet_lng:39.1}')).toContain('https://maps.google.com/?q=21.5,39.1');
    expect(await link('2099-11-19-al', `{reveal_at:'infinity',location:null}`)).not.toContain('google.com/maps');
  });

  test('a refused copy opens the announcement itself, with its own Copy', async ({ page }) => {
    await boot(page, 1440, 'queue');
    await page.evaluate(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:()=>Promise.reject(new Error('no')),writeText:()=>Promise.reject(new Error('no'))}})`);
    await cp(page, '2099-11-17').click();
    await expect(page.locator('#confirm-modal #ann-text')).toHaveValue(/Circuit Night/);
  });

  test('a phone’s week and the Sessions list have it beside the row', async ({ page }) => {
    await boot(page, 390, 'queue');
    await page.locator('#sess-strip .wk-open').click();
    const b = page.locator('.wk-pop [data-ann-cp="2099-11-21"]');
    await expect(b).toBeVisible();
    expect(await b.evaluate((e) => Math.min((e as HTMLElement).offsetWidth, (e as HTMLElement).offsetHeight))).toBeGreaterThanOrEqual(44); // its own size: the pop-up is still growing in
    await shot(page, 'phone-week');
    await b.click();
    await expect.poll(() => copied(page)).toHaveLength(1);
    await expect(page.locator('.wk-pop')).toBeVisible(); // still there for the next one
    await page.evaluate(`_wkPopClose();setStaffTab('sessions')`);
    await expect(cp(page, '2099-11-17')).toBeVisible();
    expect(await page.evaluate('document.documentElement.scrollWidth<=innerWidth')).toBe(true);
    await shot(page, 'phone-sessions');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate('renderSessions()');
    await shot(page, 'sessions');
    await cp(page, '2099-11-17').click();
    await expect.poll(() => copied(page)).toHaveLength(2);
    await expect(page.locator('#tab-sessions [data-ann-cp="2099-11-15"]')).toHaveCount(0);
  });
});
