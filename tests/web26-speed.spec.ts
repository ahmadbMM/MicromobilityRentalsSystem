import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// pwa-app-2, pwa-app-4, pwa-app-7: slow taps are measured on real devices, long staff lists skip what is off the screen, and a
// year of bookings is built in turns. Made-up data.
const nights = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 'q' + i, name: 'Rider ' + i, customer_id: 'c' + i, session_id: '2099-01-01', session_date: '2099-01-01', session_day: 'Thursday', queue_num: i + 1, status: 'waiting', type_preference: 'Road', size: 'M', price: 75, paid: false, registered_at: '2099-01-01T00:00:00Z' }));

test('a slow tap leaves one line with the screen, the handler and the device, twice a day at most, and nothing of a person', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __slw: number }).__slw = 1; });
  await stubSupabase(page, {}); await page.goto('/'); await waitForSb(page);
  const sent: Record<string, string>[] = [];
  await page.route(/\/rest\/v1\/error_log/, (r) => { if (r.request().method() === 'POST') sent.push(r.request().postDataJSON()); return r.fulfill({ status: 201, body: '' }); });
  await page.evaluate(`(()=>{const b=document.createElement('button');b.id='slowb';b.textContent='Omar Rider';b.style.cssText='position:fixed;top:0;left:0;z-index:99999;width:90px;height:60px';b.addEventListener('click',()=>{const t=performance.now();while(performance.now()-t<450);b.textContent='x'});document.body.appendChild(b)})()`);
  await page.locator('#slowb').click();
  await expect.poll(() => page.evaluate('_slw.top.size'), { timeout: 8000 }).toBeGreaterThan(0);
  await page.evaluate('_slwSend()');
  await expect.poll(() => sent.length).toBe(1);
  const s = JSON.stringify(sent[0]); expect(s).toMatch(/slow \d{3,}ms /); expect(s).toMatch(/inp (phone|tablet|computer)/); expect(s).not.toMatch(/Omar|@|\+966/);
  await page.locator('#slowb').click(); await expect.poll(() => page.evaluate('_slw.top.size'), { timeout: 8000 }).toBeGreaterThan(0);
  expect(await page.evaluate('_slwSend(),_slw.top.size')).toBeGreaterThan(0); // kept back: one was sent within 12 hours
  expect(sent).toHaveLength(1);
});

test('a year of bookings is built in turns, the same rows in the same order, and the page breathes between', async ({ page }) => {
  await stubSupabase(page, {}); await page.goto('/'); await waitForSb(page);
  const r = await page.evaluate(`(async()=>{let ticks=0;const was=_yield;_yield=()=>{ticks++;return was()};
    const rows=${JSON.stringify(nights(300))},out=await _sliced(rows,x=>{const t=performance.now();while(performance.now()-t<1);return _qMade(x)});_yield=was;
    return{ok:out.every((e,i)=>e.id===rows[i].id),n:out.length,ticks,same:JSON.stringify(out[7])===JSON.stringify(entryFromDB(rows[7]))}})()`) as { ok: boolean; n: number; ticks: number; same: boolean };
  expect(r.ok).toBe(true); expect(r.same).toBe(true); expect(r.n).toBe(300); expect(r.ticks).toBeGreaterThan(1); // it lets go of the page every 50 ms
});

test('rows off the screen are skipped in the staff lists, and a row in use is not', async ({ page }) => {
  await stubSupabase(page, {}); await unlockStaff(page); await page.goto('/'); await waitForSb(page);
  const cv = await page.evaluate(`(()=>{document.body.classList.add('view-staff');const d=document.createElement('div');d.id='am-cust-rows';d.innerHTML='<div class="am-cust"><button>a</button></div><div class="am-cust"><button aria-expanded="true">b</button></div>';document.body.appendChild(d);
    const L=[...d.children].map(x=>getComputedStyle(x).contentVisibility);d.querySelector('button').focus();L.push(getComputedStyle(d.children[0]).contentVisibility);return L})()`);
  expect(cv).toEqual(['auto', 'visible', 'visible']);
});
