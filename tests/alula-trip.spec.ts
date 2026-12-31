import { readFileSync, readdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, captureBookingRows } from './helpers/supabase';

// AlUla Trail Race Trip (the user, 2026-12-28): two nights in villas at AlUla for the AlUla Trail Race, a date inside
// MicroMobility Experiences for community members (ride_kind alula, id suffix -al). A member books a place and staff
// assign the villa; the men's villas and the women's are two dates (gender_only); staff approve every place, and the
// price is paid by bank transfer to MicroMobility's own account after the approval; the booking asks which distance the
// member runs; the race's own page is the last step and is asked about on every visit until Yes; a badge for those who go.

const AL = '2099-01-21-al';
const ALW = '2099-01-21-al-2';
const RACE_URL = 'https://www.experiencealula.com/en/whats-on/events/alula-trail-race';
const trip = (x: Record<string, unknown> = {}) => ({
  id: AL, session_date: '2099-01-21', day: 'Wednesday', status: 'open', capacity: 20, created_at: 1,
  event_kind: 'community', ride_kind: 'alula', needs_approval: true, hide_queue: true, spots: 20, open_to_all: false,
  paid_ride: true, price: 900, location: 'AlUla', gender_only: 'male', title: 'AlUla Trail Race Trip', title_ar: 'رحلة سباق درب العلا',
  bike_slots: '{"_time":"15:00 - 15:00","_out":"2099-01-23"}', ...x,
});
const women = trip({ id: ALW, gender_only: 'female' });
const booked = (x: Record<string, unknown> = {}) => ({
  id: 'q1ab2c3d', session_id: AL, session_day: 'Wednesday', session_date: '2099-01-21', queue_num: 3, name: 'Omar Haddad',
  phone: '+966500000001', type_preference: 'None', size: '', status: 'waiting', paid: false, price: 900, approval: 'pending',
  registered_at: '2099-01-02T10:00:00Z', customer_id: 'c1', race_reg: null, al_race: '23', villa: null, ...x,
});

async function custBoot(page: Page, fx: Record<string, unknown> = {}, cust: Record<string, unknown> = {}, member = true) {
  await stubSupabase(page, { sessions: [trip(), women], queue_entries: [], 'rpc:community_member': member, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Omar Haddad', email: 'omar@example.com', birth_date: '1995-05-05', gender: 'male', ...cust });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('goLanding()');
}
const card = (page: Page, id = AL) => page.locator(`#tab-register #sc-${id}`);
async function toStep(page: Page) {
  await page.evaluate(`selectEvent('community')`);
  await expect(card(page)).toBeVisible();
  await card(page).click();
  await expect.poll(() => page.evaluate('S.selSession')).toBe(AL);
  await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
  await expect(page.locator('#al-race-wrap')).toBeVisible();
}

test.describe('@customer:alula AlUla Trail Race Trip', () => {
  test('a paid stay staff approve, bike-free, a kind of its own told apart by its id', async ({ page }) => {
    await custBoot(page);
    const k = await page.evaluate(`(()=>{const s=allSessions().find(x=>x.id==='${AL}');
      return {kind:_rideKind(s),bike:_needsBike(s),approval:_isApprovalRide(s),free:_isFreeRide(s),waiver:_waiverKind(s),
        nc:_ncEntry({sessionId:'2099-02-05-al-2'}),feat:_featured(s),steps:_regSteps(s),seat:_evSeatPrice(s),time:sessionTime(s),
        out:_alOut(s),out2:_alOut({id:'2099-01-30-al',session_date:'2099-01-30'}),g:_sessGender(s),rr:_isRaceRegSess(s),wallet:_walletOk(s,[]),
        loc:_venueName({...s,location:null})};})()`);
    expect(k).toEqual({
      kind: 'alula', bike: false, approval: true, free: false, waiver: 'activity', nc: true, feat: true, steps: [1, 2, 3], seat: 900,
      time: 'Check-in 21 Jan 2099 · Check-out 23 Jan 2099', out: '2099-01-23', out2: '2099-02-01', g: 'male', rr: true, wallet: false, loc: 'AlUla',
    });
  });

  test('its two dates sit inside Experiences in the sandstone look: the stay, and whose villas', async ({ page }) => {
    await custBoot(page);
    await page.evaluate(`selectEvent('community')`);
    const men = card(page), wom = card(page, ALW);
    await expect(men).toBeVisible();
    await expect(men).toHaveClass(/ev-alula/);
    await expect(men).toContainText('AlUla Trail Race Trip');
    await expect(men).toContainText('Check-in 21 Jan 2099 · Check-out 23 Jan 2099');
    await expect(men).toContainText('Men only');
    await expect(wom).toContainText('Women only');
    await expect(men.locator('.k-art.sess-band')).toHaveCount(1);
    expect(await men.locator('.k-art').evaluate((n) => getComputedStyle(n).backgroundImage)).toContain('svg');
    await expect(men).not.toContainText(/ride|bike/i);
    // a man may not book the women's villas, and the page says so before the server would
    expect(await page.evaluate(`[_sgOk(_sessGet('${AL}'),S.loggedIn),_sgOk(_sessGet('${ALW}'),S.loggedIn)]`)).toEqual([true, false]);
    // the card stays inside the list at a phone's width
    await page.setViewportSize({ width: 320, height: 700 });
    await expect(async () => { // measured again while the page takes its new width
      const [c, w] = await Promise.all([men.boundingBox(), page.locator('#tab-register').boundingBox()]);
      expect(c && w && c.x >= w.x - 0.5 && c.x + c.width <= w.x + w.width + 0.5).toBeTruthy();
    }).toPass({ timeout: 5000 });
  });

  test('a rider who is not a member does not see it', async ({ page }) => {
    await custBoot(page, {}, {}, false);
    expect(await page.evaluate(`_infoShowSess(allSessions().find(x=>x.id==='${AL}'))`)).toBe(false);
  });

  test('the distance step, the booking, then the race’s own page as the last step', async ({ page }) => {
    const sent: { u: string; b: Record<string, unknown> }[] = [];
    page.on('request', (r) => { const m = /rpc\/(customer_set_al_race|customer_set_race_reg)/.exec(r.url()); if (m) sent.push({ u: m[1], b: r.postDataJSON() }); });
    await custBoot(page, { 'rpc:customer_set_al_race': true, 'rpc:customer_set_race_reg': true });
    const rows = await captureBookingRows(page);
    await toStep(page);
    await expect(page.locator('#reg-h')).toHaveText('Your race');
    await expect(page.locator('body')).toHaveClass(/alula-skin/);
    const opts = page.locator('#al-race-wrap .al-race');
    await expect(opts).toHaveCount(6);
    await expect(opts.nth(0)).toContainText('100 km');
    await expect(opts.nth(0)).toContainText('18+');
    await expect(opts.nth(5)).toHaveText(/Not racing/);
    // the stay, whose villas, the price and how it is paid
    const know = page.locator('#tab-register .al-panel .al-know');
    await expect(know).toContainText('Check-in');
    await expect(know).toContainText('21 Jan 2099');
    await expect(know).toContainText('23 Jan 2099');
    await expect(know).toContainText('Men’s villas');
    await expect(know).toContainText('Our team will assign your villa.');
    await expect(know).toContainText('900');
    await expect(know).toContainText('Once our team approves your booking, you pay by bank transfer here.');
    // Continue waits for a distance
    await page.locator('#al-next').click();
    await expect(page.locator('#tab-register')).toContainText('Pick your race.');
    await expect(page.locator('#reg-waiver-cb')).toHaveCount(0);
    await opts.nth(2).click();
    await expect(page.locator('#al-race-wrap .al-race.active')).toContainText('23 km');
    await page.locator('#al-next').click();
    await expect(page.locator('#reg-waiver-cb')).toBeVisible();
    await page.locator('#reg-waiver-cb').check();
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ session_id: AL, type_preference: 'None' });
    // the distance goes on the new place
    await expect.poll(() => sent.filter((x) => x.u === 'customer_set_al_race').length).toBe(1);
    expect(sent[0].b).toMatchObject({ p_id: 'c1', p_race: '23' });
    // the last step: the race's own page
    const q = page.locator('#race-gate .rr-box.al-gate');
    await expect(q.locator('#rr-title')).toHaveText('Have you registered for the race on its official page?');
    await expect(q).toContainText('Check-in 21 Jan 2099 · Check-out 23 Jan 2099');
    await q.getByRole('button', { name: 'No' }).click();
    const link = q.locator('.defe-reg-link');
    await expect(link).toHaveText('Register for the race');
    await expect(link).toHaveAttribute('href', RACE_URL);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(q).toContainText('Register on the official page to take part in the race.');
    await q.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('#race-gate .rr-box')).toHaveCount(0);
    expect(sent.filter((x) => x.u === 'customer_set_race_reg').map((x) => x.b.p_answer)).toEqual(['no']);
    // booked: waiting for approval, the transfer comes after it; the ticket keeps the way to the race's page
    const tk = page.locator('#tab-register .ticket-card').first();
    await expect(tk).toContainText('23 km');
    await expect(tk).toContainText('Men’s villas');
    await expect(tk.locator('.al-pay-wait')).toContainText('Once our team approves your booking, you pay by bank transfer here.');
    await expect(page.locator('#tab-register .defe-reg.al-reg .defe-reg-link')).toHaveAttribute('href', RACE_URL);
    await expect(page.locator('#vl-ticket-gate .vt-box')).toHaveCount(0);
  });

  test('Not racing books with no question about the race', async ({ page }) => {
    await custBoot(page, { 'rpc:customer_set_al_race': true });
    const rows = await captureBookingRows(page);
    await toStep(page);
    await page.locator('#al-race-wrap .al-race').nth(5).click();
    await page.locator('#al-next').click();
    await page.locator('#reg-waiver-cb').check();
    await page.locator('#tab-register .mm-reg-foot .btn-primary').click();
    await expect.poll(() => rows.length).toBe(1);
    await expect(page.locator('#tab-register .ticket-card').first()).toContainText('Not racing');
    await expect(page.locator('#race-gate .rr-box')).toHaveCount(0);
    await expect(page.locator('#tab-register .ticket-card .defe-reg')).toHaveCount(0);
  });

  test('approved and published: the ticket asks for the transfer to MicroMobility’s account, with the booking’s reference', async ({ page }) => {
    const b = booked({ approval: 'approved', race_reg: 'yes', villa: 'Villa 4' });
    await custBoot(page, { sessions: [trip({ hide_queue: false }), women], 'rpc:my_bookings': [b], queue_entries: [b] });
    await page.evaluate(`setCustTab('myrides')`);
    const tk = page.locator('#tab-myrides .ticket-card').first();
    await expect(tk.locator('.al-know')).toContainText('Villa 4');
    await expect(tk.locator('.al-know')).not.toContainText('Our team will assign your villa.');
    await expect(tk.locator('.al-pay-wait')).toHaveCount(0);
    await expect(tk.locator('.vt-tk')).toContainText('Transfer the amount and upload the receipt to confirm your place.');
    await tk.locator('.vt-tk .btn-primary').click();
    const g = page.locator('#vl-ticket-gate .vt-box');
    await expect(g.locator('#vt-title')).toHaveText('Pay by bank transfer');
    await expect(g.locator('#vt-sub')).toContainText('write your reference in the transfer note');
    await expect(g.locator('.vt-bank')).toContainText('900');
    await expect(g.locator('.vt-bank')).toContainText('SA82 0500 0068 2062 0017 5000');
    await expect(g.locator('.vt-bank')).toContainText('ALAB2C3D');
    await expect(tk).toContainText('900');
    await expect(tk).not.toContainText('Free');
    await expect(tk.locator('.appr-ok')).toHaveCount(0); // not "confirmed" before the transfer
    await expect(tk.locator('.cu-tk-dir')).toHaveCount(0); // and no way to the circuit
    expect(await page.evaluate(`_ktbRef({id:'q1ab2c3d',sessionId:'${AL}'})`)).toBe('ALAB2C3D');
  });

  test('before the approval is published the ticket only says the transfer comes after it', async ({ page }) => {
    const b = booked({ approval: 'approved' });
    await custBoot(page, { 'rpc:my_bookings': [b], queue_entries: [b], 'rpc:customer_set_race_reg': true });
    await page.evaluate(`setCustTab('myrides')`);
    // asked about the race's page on this visit, as its answer is none
    const q = page.locator('#race-gate .rr-box.al-gate');
    await expect(q).toBeVisible();
    await q.getByRole('button', { name: 'Yes' }).click();
    await expect(page.locator('#race-gate .rr-box')).toHaveCount(0);
    const tk = page.locator('#tab-myrides .ticket-card').first();
    await expect(tk.locator('.al-pay-wait')).toBeVisible();
    await expect(tk.locator('.vt-tk .btn-primary')).toHaveCount(0);
    await expect(tk.locator('.defe-reg-done')).toContainText('You told us you registered for the race on its official page.');
  });

  test('the stay is ahead until its check-out, and going earns the badge', async ({ page }) => {
    await custBoot(page);
    const r = await page.evaluate(`(()=>{const d=n=>_ksaYmd(Date.now()-n*864e5);
      const e=(n,st)=>({id:'x',status:st,sessionId:d(n)+'-al',sessionDate:d(n)});
      return [_bookingAhead(e(0,'waiting')),_bookingAhead(e(2,'waiting')),_bookingAhead(e(3,'waiting')),_bookingAhead({id:'y',status:'waiting',sessionId:d(2)+'-tp',sessionDate:d(2)})];})()`);
    expect(r).toEqual([true, true, false, false]);
    const src = readFileSync('app.src.html', 'utf8');
    expect(src).toContain(`alula_trip:['alula','alula','bdgAlula']`);
    expect(src).toContain(`{s:'alula_trip',on:alu,hide:true`);
    expect(await page.evaluate(`[typeof BDG_GLYPH.alula,!!BDG_SPECIAL.alula,BDG_HELD_ONLY.has('alula_trip'),t('bdgAlula')]`)).toEqual(['string', true, true, 'AlUla Trail Race Trip']);
  });

  test('Details: who, the stay, the villas, how it is paid and the race’s page', async ({ page }) => {
    await custBoot(page);
    await page.evaluate(`showSessInfo('${AL}')`);
    const box = page.locator('#bike-info-modal .ev-info.ev-alula');
    await expect(box).toContainText('Check-in 21 Jan 2099 · Check-out 23 Jan 2099');
    await expect(box).toContainText('Men only');
    await expect(box).toContainText('Men’s villas');
    await expect(box).toContainText('Our team will assign your villa.');
    await expect(box).toContainText('900');
    await expect(box).toContainText('Two nights in AlUla with the MicroMobility community');
    await expect(box.locator(`a[href="${RACE_URL}"]`)).toHaveText('Register for the race');
    await expect(box.locator('a[href*="maps"]')).toHaveCount(0);
  });

  test('in Arabic the race’s Arabic page is the link, and the home’s card says the stay’s two days', async ({ page }) => {
    await custBoot(page);
    expect(await page.evaluate(`(()=>{S.lang='ar';const u=_alRaceUrl();S.lang='en';return u;})()`)).toBe('https://www.experiencealula.com/ar/whats-on/events/alula-trail-race');
    expect(readFileSync('app.src.html', 'utf8')).toContain(`evAlName:"رحلة سباق درب العلا"`);
    expect(await page.evaluate(`_hxWhen(_sessGet('${AL}'))`)).toMatch(/21 Jan.* - .*23 Jan/);
  });
});

test.describe('@staff:alula AlUla Trail Race Trip, staff', () => {
  test('the roster shows the distance, the villa and the receipt, and the row’s menu sets the villa', async ({ page }) => {
    const sent: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (/rpc\/staff_set_al_villa/.test(r.url())) sent.push(r.postDataJSON()); });
    await stubSupabase(page, { sessions: [trip(), women], queue_entries: [booked({ race_reg: 'yes' }), booked({ id: 'q2', name: 'Ali Saleh', customer_id: 'c2', villa: 'Villa 2', al_race: 'none' })], 'rpc:staff_set_al_villa': true });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    const c = await page.evaluate(`(()=>{const e=getQueue().find(x=>x.id==='q1ab2c3d'),f=getQueue().find(x=>x.id==='q2');
      const h=x=>{const d=document.createElement('div');d.innerHTML=_ktRaceCell(x);return d.textContent.replace(/\\s+/g,' ').trim();};
      return [e.alRace,f.villa,h(e),h(f),_raceRegCell(e).includes('rr-yes'),_paidToOrg({...e,paid:true,pay_method:'transfer'})];})()`) as [string, string, string, string, boolean, boolean];
    expect(c[0]).toBe('23');
    expect(c[1]).toBe('Villa 2');
    expect(c[2]).toContain('23 km');
    expect(c[2]).toContain('Villa: —');
    expect(c[2]).toContain('ALAB2C3D');
    expect(c[3]).toContain('Not racing');
    expect(c[3]).toContain('Villa 2');
    expect(c[4]).toBe(true);
    expect(c[5]).toBe(false); // the transfer reaches MicroMobility's own account
    // the villa's pop-up: the villas already given on the date are offered, the name is saved by the server
    await page.evaluate(`_alStEdit('q1ab2c3d')`);
    const m = page.locator('#booking-edit-modal .modal-box');
    await expect(m.locator('#alst-title')).toContainText('Omar Haddad');
    await expect(m.locator('#alst-used option')).toHaveCount(1);
    await m.locator('#alst-villa').fill('  Villa   2 ');
    await m.locator('#alst-save').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ p_entry: 'q1ab2c3d', p_villa: 'Villa 2' });
    await expect(m).toHaveCount(0);
    expect(await page.evaluate(`getQueue().find(x=>x.id==='q1ab2c3d').villa`)).toBe('Villa 2');
  });
});

test.describe('@customer:alula AlUla Trail Race Trip, the database', () => {
  test('the migration teaches the server the kind, the transfer and the two answers', () => {
    const dir = 'supabase/migrations';
    const f = readdirSync(dir).find((x) => x.endsWith('_alula_trip.sql'));
    expect(f).toBeTruthy();
    const sql = readFileSync(`${dir}/${f}`, 'utf8');
    for (const s of ['customer_set_al_race', 'staff_set_al_villa', '_alula_entry_guard', 'ONE_PER_SESSION', `'kind:alula'`, `'alula_trip'`,
      `in ('vlap', 'arena', 'ktbus', 'alula')`, `q.approval = 'approved'`, `rk in ('ktbus', 'alula')`, `_cust_token_ok(p_id, p_token)`,
      `grant execute on function public.customer_set_al_race(text, text, text, text) to anon, authenticated`,
      `grant execute on function public.staff_set_al_villa(text, text) to authenticated`]) expect(sql).toContain(s);
    // the first two dates are made closed: the user opens them
    const rows = readFileSync('supabase/checks/alula-trip-sessions-2027-01-21.sql', 'utf8');
    expect(rows).toContain(`'2027-01-21-al'`);
    expect(rows).toContain(`'2027-01-21-al-2'`);
    expect(rows).toContain(`'closed'`);
    expect(rows).not.toMatch(/'open'/);
  });
});
