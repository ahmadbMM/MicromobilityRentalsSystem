import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// The Triathlon Youth Session and the Triathlon KSA Federation National Team tag (the user, 2026-12-14: a HIDDEN session
// for the Saudi Triathlon Federation's athletes, Sundays 5:15 to 6:30 AM, all under 18). ride_kind tyouth, id suffix -ty,
// required_tag_id tag_tri_nt, open_to_all true: the tag alone admits, no membership. Riders pick a bike type as on a
// circuit night, each fare crossed out with "Free · 100% discount". All Supabase traffic is stubbed: the server's own
// filter (list_sessions, the table's RLS) is the migration's, so a non-holder's stub simply carries no tyouth row.

const TY = '2099-12-20-ty';
const TY_MAP = 'https://maps.app.goo.gl/2wA81n7CxXCaJaP38';
const SAT_MAP = 'https://maps.app.goo.gl/pdcMn1mGcCdabia7A?g_st=ic';
const ty = {
  id: TY, session_date: '2099-12-20', day: 'Sunday', status: 'open', capacity: 20, created_at: 1,
  event_kind: 'community', ride_kind: 'tyouth', needs_approval: false, hide_queue: true, spots: 20, open_to_all: true,
  required_tag_id: 'tag_tri_nt', paid_ride: false, price: 0, title: null, meet_url: TY_MAP,
  bike_slots: '{"_time":"05:15 - 06:30"}',
};
const sat = {
  id: '2099-12-19', session_date: '2099-12-19', day: 'Saturday', status: 'open', capacity: 120, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, spots: 120, open_to_all: false,
  meet_url: SAT_MAP, bike_slots: '{"_time":"06:00 - 06:30"}',
};
const tag = (id: string, slug: string, name: string, color: string) => ({ id, slug, name, color, description: null, locked: true, auto_grant: false });
const tags = [tag('tag_saturday', 'saturday', 'Community', '#0c7a3d'), tag('tag_tri_nt', 'tri-nt', 'Triathlon KSA Federation National Team', '#006c35')];
const cust = (id: string, name: string) => ({ id, name, email: id + '@example.test', phone: '05000000' + id.slice(1).padStart(2, '0'), height: 150, created_at: '2026-01-01T00:00:00Z' });
const customers = [cust('c1', 'Yousef Youth'), cust('c2', 'Nora Nobody')];
const customer_tags = [{ customer_id: 'c1', tag_id: 'tag_tri_nt', added_by: 'staff', added_at: 1, note: null }];

// holder: the stub hands the tyouth row, as list_sessions does to a holder alone
async function custBoot(page: Page, member: boolean, holder: boolean) {
  await stubSupabase(page, { sessions: holder ? [ty, sat] : [sat], queue_entries: [], 'rpc:community_member': member });
  await loginCustomer(page, { id: 'c1', name: 'Yousef Youth', email: 'yousef@example.com', birth_date: '2011-05-05' });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('goLanding()');
}
async function staffBoot(page: Page, fx: Record<string, unknown> = {}) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await stubSupabase(page, { sessions: [ty, sat], bikes: [], queue_entries: [], tags, customers, customer_tags, staff_options: [], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
}

test.describe('@customer:tyouth Triathlon Youth Session', () => {
  test('a holder who is not a member gets into Experiences to it and books on, with no members pop-up', async ({ page }) => {
    await custBoot(page, false, true);
    const k = await page.evaluate(`(()=>{const s=allSessions().find(x=>x.id==='${TY}');
      return {kind:_rideKind(s),bike:_needsBike(s),approval:_isApprovalRide(s),gathers:_gathersTime(s),party:_isGroupRide(s),
        max:_maxRiders(s),feat:_featured(s),exp:_evMatch(s,'community'),ev:_evOf(s),free:_isFreeRide(s),time:sessionTime(s),
        where:_venueName(s),map:_ownMapUrl(s),noCount:_wcNoCount(s),waiver:_waiverKind(s)};})()`);
    expect(k).toEqual({
      kind: 'tyouth', bike: true, approval: false, gathers: false, party: false, max: 1, feat: false, exp: true, ev: 'community',
      free: true, time: '5:15 AM - 6:30 AM', where: 'Meeting point', map: TY_MAP, noCount: true, waiver: 'ride',
    });
    await page.evaluate(`selectEvent('community')`);
    await expect(page.locator('#confirm-modal .cm-box')).toHaveCount(0);
    const card = page.locator('#tab-register .sess-card.ev-tyouth');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Triathlon Youth Session');
    await expect(page.locator('#tab-register .sess-card')).toHaveCount(1); // the Saturday ride stays the members'
    await card.click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe(TY);
    await expect(page.locator('#confirm-modal .cm-box')).toHaveCount(0);
    expect(await page.evaluate(`_infoFacts(allSessions().find(x=>x.id==='${TY}')).map(r=>r[1]).join(' ')`)).toContain('Triathlon KSA Federation National Team athletes');
  });

  test('the bike step shows each circuit fare crossed out, then Free · 100% discount', async ({ page }) => {
    await custBoot(page, true, true);
    await page.evaluate(`selectEvent('community')`);
    await page.locator('#tab-register .sess-card.ev-tyouth').click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe(TY);
    await page.evaluate(`S.regStep=2;renderRegister()`);
    const road = page.locator('#reg-type-wrap-0 [data-type="Road"] .tp-price.ty-free');
    await expect(road).toBeVisible();
    await expect(road.locator('s')).toContainText(String(await page.evaluate(`priceForType('Road')`)));
    await expect(road).toContainText('Free · 100% discount');
    await expect(page.locator('#reg-type-wrap-0 [data-type="Any"]')).toHaveCount(0); // no Any for riders
    await expect(page.locator('#reg-type-wrap-0 [data-type="Own"]')).toHaveCount(0); // our bikes only: no own bike (2026-12-14)
    expect(await page.evaluate(`_ownOffered(_sessDisp(S.selSession))`)).toBe(false);
    await page.evaluate(`setBikeType(0,'Road')`);
    expect(await page.evaluate(`[S.regQty,_regGrandStr(_sessDisp(S.selSession))]`)).toEqual([1, 'Free']);
  });

  test('a non-holder never sees it: no card, no date, and a link to it opens nothing', async ({ page }) => {
    await custBoot(page, true, false);
    await page.evaluate(`selectEvent('community')`);
    await expect(page.locator('#tab-register .sess-card.ev-saturday')).toBeVisible();
    await expect(page.locator('#tab-register .sess-card.ev-tyouth')).toHaveCount(0);
    expect(await page.evaluate(`allSessions().some(x=>x.ride_kind==='tyouth')`)).toBe(false);
    await expect(page.locator('body')).not.toContainText('Triathlon Youth Session');
    await page.goto(`/?ev=community&session=${TY}`);
    await waitForSb(page);
    expect(await page.evaluate('S.selSession')).not.toBe(TY);
    await expect(page.locator('body')).not.toContainText('Triathlon Youth Session');
  });
});

test.describe('@staff:sessions Triathlon Youth Session', () => {
  test('the new session form saves it hidden behind its tag, open to every holder, free', async ({ page }) => {
    await staffBoot(page, { sessions: [sat] });
    await page.evaluate(`setStaffTab('sessions');S.showAddSession=true;renderSessions()`);
    await page.locator('#tab-sessions .ev-pick.ev-tyouth').click();
    await expect(page.locator('#tab-sessions .ev-pick.ev-tyouth')).toHaveText('Triathlon Youth Session');
    await expect(page.locator('#tab-sessions .ss-hint', { hasText: 'Triathlon Youth Session' })).toContainText('National Team tag');
    await expect(page.locator('#ns-spots')).toHaveValue('20');
    await expect(page.locator('#ns-map')).toHaveValue(TY_MAP);
    await expect(page.locator('#ns-route')).toHaveCount(0);
    expect(await page.evaluate(`[S.newSessStartTime,S.newSessEndTime,_nsComm(),_nsSeats(),_nsKind(),_sessIdSuffix('tyouth')]`)).toEqual(['05:15', '06:30', true, true, 'tyouth', '-ty']);
    const posts: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.url().includes('/rest/v1/sessions') && r.method() === 'POST') { try { posts.push(r.postDataJSON()); } catch { /* */ } } });
    await page.locator('#ns-date').fill('2099-12-27');
    await page.evaluate(`addSession()`);
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]).toMatchObject({ id: '2099-12-27-ty', capacity: 20, spots: 20, event_kind: 'community', ride_kind: 'tyouth',
      required_tag_id: 'tag_tri_nt', open_to_all: true, paid_ride: false, price: 0, needs_approval: false, hide_queue: true, title: null,
      meet_url: TY_MAP });
    expect(String(posts[0].bike_slots)).toContain('"_time":"05:15 - 06:30"');
  });

  test('the editor keeps required_tag_id', async ({ page }) => {
    await staffBoot(page);
    await page.waitForFunction(`allSessions().length>0`);
    const writes: string[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/sessions')) writes.push(r.postData() || ''); });
    await page.evaluate(`S.editSessionId='${TY}';S.editSessDate='2099-12-20';S.editSessStatus='open';
      S.editSessTitle='';S.editSessMapUrl='${TY_MAP}';S.editSessTotal=20;saveSessionEdit()`);
    await expect.poll(() => writes.some((w) => w.includes('required_tag_id')), { timeout: 6000 }).toBe(true);
    const ce = writes.map((w) => JSON.parse(w)).find((w) => 'required_tag_id' in w);
    expect(ce).toMatchObject({ required_tag_id: 'tag_tri_nt', open_to_all: true, needs_approval: false, hide_queue: true });
    const kind = writes.map((w) => JSON.parse(w)).find((w) => 'ride_kind' in w);
    expect(kind).toMatchObject({ ride_kind: 'tyouth', paid_ride: false });
  });

  test('its names and mark, never in the announcements, offered to invite only a holder', async ({ page }) => {
    await staffBoot(page);
    await page.waitForFunction('(S.customers||[]).length>0&&(S.customerTags||[]).length>0');
    const s = `allSessions().find(x=>x.id==='${TY}')`;
    expect(await page.evaluate(`[_sessShort(${s}),_evClass(${s}),KIND_IC.tyouth,SESS_MK_IC.tyouth,_editSeats(${s}),_stockEvName('Triathlon Youth Session'),_evName(${s})]`))
      .toEqual(['Tri Youth', 'ev-tyouth', 'bike', 'bike', true, true, 'Triathlon Youth Session']);
    expect(await page.evaluate(`[_annWeekSess(_wkSunOf('2099-12-20')).some(x=>x.id==='${TY}'),_annWeekSess(_wkSunOf('2099-12-19')).some(x=>x.id==='2099-12-19')]`))
      .toEqual([false, true]);
    const offered = (cid: string) => page.evaluate(`(()=>{S._ivt={cid:'${cid}',bid:'',k:'',q:'',lang:'en'};return _ivtListHtml(S._ivt).includes('data-ivt="${TY}"');})()`);
    expect(await offered('c1')).toBe(true);
    expect(await offered('c2')).toBe(false);
  });
});

test.describe('@staff:tags The National Team tag', () => {
  test('its outlined chip and the federation logo beside the holder\'s name', async ({ page }) => {
    await staffBoot(page);
    await page.waitForFunction('(S.customers||[]).length>0&&(S.customerTags||[]).length>0');
    await page.evaluate(`setStaffTab('customers');S.communityTab='accounts';renderCustomers()`);
    const nameRow = (name: string) => page.locator('#am-cust-rows .am-cust', { has: page.locator('.am-cust-name', { hasText: name }) });
    const chip = nameRow('Yousef Youth').locator('.am-chip.tag-brand', { has: page.locator('.tag-svg-tnt') });
    await expect(chip).toHaveCount(1);
    await expect(chip).toHaveCSS('color', 'rgb(0, 108, 53)');
    await expect(chip.locator('img[src$="/assets/tag-stf.png"]')).toHaveCount(1); // the federation's logo, no NT (2026-12-14)
    await expect(chip.locator('.pro-wd')).toHaveCount(0);
    const mk = nameRow('Yousef Youth').locator('.am-c-nm .tnt-mk');
    await expect(mk).toHaveCount(1);
    await expect(mk).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(nameRow('Nora Nobody').locator('.tnt-mk')).toHaveCount(0);
  });
});

test.describe('@build Triathlon Youth Session outside the page', () => {
  test('the passes, the calendar feed and the migration know the kind and keep it from non-holders', async () => {
    expect(readFileSync('functions/api/ics.js', 'utf8')).toContain("tyouth: ['Triathlon Youth Session', 'جلسة الترايثلون للناشئين'");
    expect(readFileSync('functions/api/google-wallet.js', 'utf8')).toContain('tyouth: "Triathlon Youth Session"');
    expect(readFileSync('functions/api/wallet-pass.js', 'utf8')).toContain('"Triathlon Youth Session"');
    const m = readFileSync('supabase/migrations/20261214120000_triathlon_youth.sql', 'utf8');
    expect(m).toContain("('tag_tri_nt', 'tri-nt', 'Triathlon KSA Federation National Team', '#006c35',");
    expect(m).toContain("'ktbus','fri','t100r','tyouth'));");
    expect(m).toContain("when 'tyouth' then 'Triathlon Youth Session'");
    expect(m).toContain('s.required_tag_id IS NOT NULL');
    expect(m).toContain("values ('20261214120000', 'triathlon_youth')");
    expect((m.match(/\('kind:tyouth', '[a-z]{2}',/g) || []).length).toBe(11);
    expect(m.replace(/--.*$/gm, '')).not.toMatch(/\b(drop (table|function|view)|delete from)\b/i);
  });
});
