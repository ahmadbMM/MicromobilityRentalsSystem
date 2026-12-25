import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
const ME='11111111-1111-1111-1111-111111111111',A='22222222-2222-2222-2222-222222222222',B='33333333-3333-3333-3333-333333333333',C='44444444-4444-4444-4444-444444444444';
// Team > Part-timers (the user, 2026-12-17): a volunteer's hours are logged from the Log hours form to the rider account
// their staff account links (staff_volunteer_hours_add, no session); one with no rider account is offered the link; the
// close-out's tick keeps its size so the names beside it do not wrap over each other.
test('volunteers get hours from Log hours; the close-out tick stays small', async ({ page }) => {
  await stubSupabase(page, {
    sessions: [{ id:'ra', day:'Sunday', session_date:'2026-12-16', capacity:40, status:'closed', created_at:1, location:'JCC', addons:null, bike_slots: JSON.stringify({ _time:'20:00 - 23:00', _total:40 }) }], part_timers: [
      { user_id: A, name: 'Abdualrahman Reda', active: true, category: 'part_timer', place_id: 1 },
      { user_id: B, name: 'Lobaabah Sait', active: true, category: 'volunteer', place_id: 1 },
      { user_id: C, name: 'Malek Khalifa', active: true, category: 'volunteer', place_id: 1 }],
    part_timer_places: [{ id: 1, name: 'JCC', active: true }],
    'rpc:staff_crew_links': [{ user_id: C, customer_id: 'c1', rider_name: 'Malek Khalifah', total_hours: 3, night_hours: 0 }],
    part_timer_kinds: [{ id: 1, name: 'Welcome', rate: 25, active: true }], part_timer_shifts: [], part_timer_payouts: [],
    'rpc:staff_part_timer_accounts': [{ user_id: ME, email: 'o@x.com', display_name: 'Owner', role: 'admin' },{ user_id: A, email: 'abdualrahman_reda@hotmail.com', role: 'frontdesk' },{ user_id: B, email: 'lobaabah.sait@outlook.sa', role: 'frontdesk' },{ user_id: C, email: 'malekkm1239@gmail.com', role: 'frontdesk' }],
    'rpc:staff_operator_list': [], 'rpc:staff_team_list': [],
  });
  await unlockStaff(page);
  await page.goto('/team/part-timers');
  await waitForSb(page);
  await expect(page.locator('#tab-team .pt-people')).toBeVisible();
  await page.evaluate(()=>(window as unknown as Record<string,(...a:unknown[])=>void>)._ptcOpen('ra',[]));
  const cb=page.locator('#ptc-on-0');await expect(cb).toBeVisible();
  const bx=await cb.boundingBox();expect(bx!.width).toBeLessThan(40);
  await page.evaluate(()=>(window as unknown as Record<string,()=>void>)._ptcClose());
  await page.selectOption('#pt-who', B);
  await expect(page.locator('#pt-vol-link')).toBeVisible();await expect(page.locator('#pt-kind')).toHaveCount(0);await expect(page.locator('#pt-rate')).toHaveCount(0);
  let sent:Record<string,unknown>|null=null; await page.route('**/rest/v1/rpc/staff_volunteer_hours_add', async r=>{sent=r.request().postDataJSON();await r.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify({ok:true,id:9,total:6,reached:0})});});
  await page.selectOption('#pt-who', C); await page.waitForTimeout(300);
  await page.fill('#pt-hours','3'); await page.fill('#pt-date','2026-12-16');
  await page.locator('#tab-team .pt-log .btn-primary').click();
  await expect.poll(()=>sent).not.toBeNull();
  expect(sent).toMatchObject({p_customer:'c1',p_hours:3,p_on:'2026-12-16',p_session:null});
  // with a ride picked the hours are that night's (full review 2026-12-22, app50-2): the close-out's call, which ties
  // them to the session, so the rota and the close-out see them
  let night:Record<string,unknown>|null=null; await page.route('**/rest/v1/rpc/staff_crew_volunteer_hours', async r=>{night=r.request().postDataJSON();await r.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify({ok:true,n:1,failed:[]})});});
  await expect(page.locator('#pt-hours')).toHaveValue(''); // the first save is back and has emptied the form: a ride picked before that was emptied with it
  sent=null;
  await page.evaluate(()=>(window as unknown as Record<string,(...a:unknown[])=>void>)._ptPickRide('ra'));
  await page.fill('#pt-hours','2');
  await page.locator('#tab-team .pt-log .btn-primary').click();
  await expect.poll(()=>night).not.toBeNull();
  expect(night).toEqual({p_session:'ra',p_rows:[{user_id:C,hours:2}]});
  expect(sent).toBeNull();
  // a second entry for the same night minutes later is asked about and then logged; a typed note goes with it (full review 2026-12-25)
  const asked:Record<string,unknown>[]=[]; await page.route('**/rest/v1/rpc/staff_crew_volunteer_hours', async r=>{const b=r.request().postDataJSON() as Record<string,unknown>;asked.push(b);await r.fulfill({status:200,headers:{'access-control-allow-origin':'*','content-type':'application/json'},body:JSON.stringify(b.p_again===true?{ok:true,n:1,failed:[]}:{ok:true,n:0,failed:[{user_id:C,error:'ALREADY_LOGGED'}]})});});
  await expect(page.locator('#pt-hours')).toHaveValue('');
  await page.evaluate(()=>(window as unknown as Record<string,(...a:unknown[])=>void>)._ptPickRide('ra'));
  await page.fill('#pt-hours','1'); await page.fill('#pt-note','stayed late');
  await page.locator('#tab-team .pt-log .btn-primary').click();
  await expect(page.locator('#confirm-modal')).toContainText('Malek Khalifa already has hours on this session.');
  await page.locator('#confirm-modal button', { hasText: 'Log as well' }).click();
  await expect.poll(()=>asked.length).toBe(2);
  expect(asked[1]).toEqual({p_session:'ra',p_rows:[{user_id:C,hours:1,note:'stayed late'}],p_again:true});
  await expect(page.locator('#pt-hours')).toHaveValue(''); // logged: the form is emptied
});
