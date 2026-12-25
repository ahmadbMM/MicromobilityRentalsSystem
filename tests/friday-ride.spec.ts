import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// The Friday Ride and its tag (the user, 2026-12-06: "create a new friday ride under micromobility experiences only make
// it visible for accounts that hold the new Friday badge i want you to create", then their picks): a session kind inside
// MicroMobility Experiences, not featured, seen only by accounts holding the Friday Ride tag that are community members.
// Until its details come it is the Wednesday Community Ride's shape. The tag: a bike and FRI outlined in coral #c2410c on
// a white chip, staff-only, given by hand. All Supabase traffic is stubbed: the server's own filter (list_sessions, the
// table's RLS) is the migration's; these check the page never shows it to a non-member and the forms gate every row.
// 2026-12-10, the user: "for the friday ride i want it to under the micromobility experiences card and only people with the
// tag to be able to register for it", then "don't add the bike step": everyone in Experiences sees it, its tag's holders
// book it (fri_holder; the database's FRI_TAG, 20261210180000), member or not, own bikes, no charge, no required_tag_id.
// 2026-12-20, the user: "let the friday ride be based on approval the same way the saturday social ride is ... and add 2
// options 60km avg of 28km/h and 80km avg of 32km/h": needs_approval on every new date, and ride_group f60 | f80
// (20261220120000), asked on a step of its own.

const FR = '2099-12-04-fr';
const SAT_MAP = 'https://maps.app.goo.gl/pdcMn1mGcCdabia7A?g_st=ic';
const FRI_MAP = 'https://maps.app.goo.gl/C9xTPm2dJPRsnoXk8?g_st=ic';
const CORAL = 'rgb(194, 65, 12)';
const fri = {
  id: FR, session_date: '2099-12-04', day: 'Friday', status: 'open', capacity: 500, created_at: 1,
  event_kind: 'community', ride_kind: 'fri', needs_approval: true, hide_queue: true, spots: 500, open_to_all: false,
  required_tag_id: null, paid_ride: false, price: null, title: null, meet_url: SAT_MAP,
  bike_slots: '{"_time":"06:00 - 06:30"}',
};
const sat = {
  id: '2099-12-05', session_date: '2099-12-05', day: 'Saturday', status: 'open', capacity: 120, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, spots: 120, open_to_all: false,
  meet_url: SAT_MAP, bike_slots: '{"_time":"06:00 - 06:30"}',
};
const tag = (id: string, slug: string, name: string, color: string) => ({ id, slug, name, color, description: null, locked: true, auto_grant: false });
const tags = [tag('tag_saturday', 'saturday', 'Community', '#0c7a3d'), tag('tag_friday', 'friday', 'Friday Ride', '#c2410c')];
const cust = (id: string, name: string) => ({ id, name, email: id + '@example.test', phone: '05000000' + id.slice(1).padStart(2, '0'), height: 170, created_at: '2026-01-01T00:00:00Z' });
const customers = [cust('c1', 'Faris Friday'), cust('c2', 'Nora Nobody')];
const customer_tags = [{ customer_id: 'c1', tag_id: 'tag_friday', added_by: 'staff', added_at: 1, note: null }];
const row = (n: number, cid: string, name: string) => ({
  id: 'q' + n, session_id: sat.id, session_day: 'Saturday', session_date: sat.session_date, queue_num: n, name, customer_id: cid,
  phone: '', email: '', type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 0, registered_at: '2099-12-01T10:00:00Z',
});

async function custBoot(page: Page, member: boolean, holder = true) {
  await stubSupabase(page, { sessions: [fri, sat], queue_entries: [], 'rpc:community_member': member, 'rpc:fri_holder': holder });
  await loginCustomer(page, { id: 'c1', name: 'Faris Friday', email: 'faris@example.com', birth_date: '1995-05-05' });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('goLanding()');
}
async function staffBoot(page: Page, fx: Record<string, unknown> = {}) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await stubSupabase(page, { sessions: [fri, sat], bikes: [], queue_entries: [], tags, customers, customer_tags, staff_options: [], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
}

test.describe('@customer:fri Friday Ride', () => {
  test('a holder who is a member finds it inside Experiences, not featured, with no bike step', async ({ page }) => {
    await custBoot(page, true);
    const k = await page.evaluate(`(()=>{const s=allSessions().find(x=>x.id==='${FR}');
      return {kind:_rideKind(s),bike:_needsBike(s),approval:_isApprovalRide(s),groups:_hasRideGroups(s),gathers:_gathersTime(s),
        party:_isGroupRide(s),max:_maxRiders(s),feat:_featured(s),exp:_evMatch(s,'community'),ev:_evOf(s),km:_rideKm(s),
        time:sessionTime(s),where:_venueName(s),map:_ownMapUrl(s),noCount:_wcNoCount(s),show:_infoShowSess(s)};})()`);
    expect(k).toEqual({
      kind: 'fri', bike: false, approval: true, groups: true, gathers: true, party: true, max: 2, feat: false, exp: true,
      ev: 'community', km: 60, time: 'Gathering 6 AM · Start 6:30 AM', where: 'Meeting point', map: SAT_MAP, noCount: true, show: true,
    });
    await expect(page.locator('#land-events .hx-x.ev-fri')).toHaveCount(1);
    expect(await page.evaluate(`_featLand().some(s=>s.id==='${FR}')`)).toBe(false);
    await page.evaluate(`selectEvent('community')`);
    const card = page.locator('#tab-register .sess-card.ev-fri');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Friday Ride');
    await expect(card).not.toContainText(/left|places/i);
    await expect(card).not.toContainText('Free'); // no Free chip (the user, 2026-12-10)
    expect(await page.evaluate(`_sessFromPrice(allSessions().find(x=>x.id==='${FR}'))`)).toBe('');
    await expect(page.locator('#tab-register .sess-feat .ev-fri')).toHaveCount(0);
  });

  test('a member without the tag sees it in Experiences, and is told only tag holders register', async ({ page }) => {
    await custBoot(page, true, false);
    await expect(page.locator('#land-events .hx-x.ev-fri')).toHaveCount(1);
    await page.evaluate(`selectEvent('community')`);
    const card = page.locator('#tab-register .sess-card.ev-fri');
    await expect(card).toBeVisible();
    await card.click();
    await expect(page.locator('#confirm-modal .fri-lock')).toBeVisible();
    await expect(page.locator('#confirm-modal .fri-lock')).toContainText('Only Friday Ride tag holders can register for this ride.');
    expect(await page.evaluate('S.selSession')).toBeFalsy();
    // Details say who registers
    expect(await page.evaluate(`_infoFacts(allSessions().find(x=>x.id==='${FR}')).map(r=>r[1]).join(' ')`)).toContain('Friday Ride tag holders');
  });

  // 2026-12-13, the user: "allow the friday tag even if no community tag to enter the friday ride and book it" (20261213190000)
  test('a holder who is not a member gets into Experiences to the Friday Ride and books on', async ({ page }) => {
    await custBoot(page, false, true);
    await page.evaluate(`selectEvent('community')`);
    await expect(page.locator('#tab-register .sess-card.ev-fri')).toBeVisible();
    await expect(page.locator('#tab-register .sess-card')).toHaveCount(1); // the Saturday ride stays the members'
    await page.locator('#tab-register .sess-card.ev-fri').click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe(FR);
    await expect(page.locator('#confirm-modal .cm-box')).toHaveCount(0);
  });

  // Full review 2026-12-22: the holder who is not a member reads the ride's Details too, the row names its tag (not
  // "Community members"), and a Friday booking is a ride for the counts and the words though it has no bike of ours.
  test('a holder who is not a member gets the Details button, and a Friday booking counts as a ride', async ({ page }) => {
    await custBoot(page, false, true);
    await page.evaluate(`selectEvent('community')`);
    const card = page.locator('#tab-register .sess-card.ev-fri');
    await expect(card).toBeVisible();
    await expect.poll(() => page.evaluate(`_infoShowSess(allSessions().find(x=>x.id==='${FR}'))`)).toBe(true);
    await expect(page.locator('#tab-register .sess-wrap:has(.sess-card.ev-fri) [aria-label^="Details"]')).toHaveCount(1);
    await expect(card.locator('.mo-mark')).toHaveText('Friday Ride tag holders');
    expect(await page.evaluate(`(()=>{const e={sessionId:'${FR}',status:'done'};return [_ncEntry(e),_ncRide(e),_ncRide({sessionId:'2099-12-11-fr'}),_ncRide({sessionId:'2099-12-11-yg'})];})()`))
      .toEqual([true, false, false, true]);
  });

  // 2026-12-13, the user: "whenever a non communtiy members when he clicks a community session to register show the him the
  // community application button as we used to do"
  test('anyone else who is not a member meets the members pop-up with the application, on the card and on the date', async ({ page }) => {
    await custBoot(page, false, false);
    await page.evaluate(`selectEvent('community')`);
    const pop = page.locator('#confirm-modal .cm-box');
    await expect(pop.locator('#cm-title')).toHaveText('Community members only');
    await expect(pop.locator('.cm-apply')).toHaveText('Apply for MicroMobility’s Community Membership');
    expect(await page.evaluate('S.selEvent')).not.toBe('community');
    await page.evaluate('closeConfirm()');
    // the date itself (Home's row, a link): the same pop-up, never the tag's lock, and no date picked
    expect(await page.evaluate(`_sessGate(allSessions().find(x=>x.id==='${FR}'))`)).toBe(false);
    await expect(pop.locator('.cm-apply')).toBeVisible();
    await expect(pop.locator('#cm-title')).toHaveText('Friday Ride'); // named, with whose it is
    await expect(pop.locator('.lkr-who')).toHaveText('Friday Ride tag holders');
    await expect(pop.locator('.lkr-m')).toContainText('Our community rides are'); // a ride, though the bike is their own
    await expect(pop.locator('.cm-sat')).toHaveCount(0); // no Saturday ride code way in on the Friday Ride
    await expect(page.locator('#confirm-modal .fri-lock')).toHaveCount(0);
    expect(await page.evaluate('S.selSession')).toBeFalsy();
  });

  test('the database refusing a non-member without the tag opens the members pop-up too', async ({ page }) => {
    await custBoot(page, true, true);
    expect(await page.evaluate(`_rideRuleRefusal({message:'This ride is for community members only.',details:'MEMBERS_ONLY'})`)).toBe('MEMBERS_ONLY');
    const m = readFileSync('supabase/migrations/20261213190000_fri_tag_or_apply.sql', 'utf8');
    expect(m).toContain("and (new.customer_id is null or not _fri_holder(new.customer_id)) then");
    expect(m).toContain("if new.customer_id is null or not _member_active(new.customer_id) then");
    expect(m).toContain("values ('20261213190000', 'fri_tag_or_apply')");
  });
});

test.describe('@customer:fri Friday Ride options', () => {
  test('a holder picks 60 or 80 km on its own step, and the review says which', async ({ page }) => {
    await custBoot(page, true, true);
    await page.evaluate(`selectEvent('community')`);
    await page.locator('#tab-register .sess-card.ev-fri').click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe(FR);
    expect(await page.evaluate(`(()=>{const s=allSessions().find(x=>x.id==='${FR}');return [_regSteps(s).includes(2),_rgList(s),_rgFor(s,'beg'),_rgFor(s,'f60'),_rideKm(s,'f80')];})()`))
      .toEqual([true, ['f60', 'f80'], false, true, 80]);
    await page.evaluate(`S.regStep=2;renderRegister()`);
    const pills = page.locator('#reg-group-wrap [data-rg]');
    await expect(pills).toHaveCount(2);
    await expect(pills.nth(0)).toContainText('Avg 28 km/h');
    await expect(pills.nth(0)).toContainText('60 km');
    await expect(pills.nth(1)).toContainText('Avg 32 km/h');
    await expect(pills.nth(1)).toContainText('80 km');
    await expect(page.locator('#reg-group-wrap .type-info-btn')).toHaveCount(0); // no picture sheet
    await expect(page.locator('#tab-register .sr-route')).toHaveCount(0); // the Saturday route is not drawn
    await page.locator('#fr-next').click();
    await expect(page.locator('#reg-group-wrap [data-group-err]')).toHaveText(/group/i);
    expect(await page.evaluate('S.regStep')).toBe(2);
    await pills.nth(1).click();
    await page.locator('#fr-next').click();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(3);
    await expect(page.locator('#tab-register .cu-rv-grp')).toHaveText('Avg 32 km/h · 80 km');
  });
});

test.describe('@staff:sessions Friday Ride', () => {
  test('the new session form saves it for everyone to see, free, no required_tag_id', async ({ page }) => {
    await staffBoot(page, { sessions: [sat] });
    await page.evaluate(`setStaffTab('sessions');S.showAddSession=true;renderSessions()`);
    await page.locator('#tab-sessions .ev-pick.ev-fri').click();
    await expect(page.locator('#tab-sessions .ev-pick.ev-fri')).toHaveText('Friday Ride');
    await expect(page.locator('#tab-sessions .ss-hint', { hasText: 'Friday ride' })).toContainText('Friday Ride tag');
    await expect(page.locator('#ns-spots')).toHaveValue('500');
    await expect(page.locator('#ns-map')).toHaveValue(FRI_MAP);
    await expect(page.locator('#newSessKm-all')).toHaveCount(0);
    await expect(page.locator('#newSessKm-f60')).toHaveValue('60');
    await expect(page.locator('#newSessKm-f80')).toHaveValue('80');
    await expect(page.locator('#ns-route')).toHaveCount(0);
    expect(await page.evaluate(`[S.newSessStartTime,S.newSessEndTime,_nsComm(),_nsSeats(),_nsKind(),_sessIdSuffix('fri')]`)).toEqual(['06:30', '07:00', true, true, 'fri', '-fr']);
    const posts: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.url().includes('/rest/v1/sessions') && r.method() === 'POST') { try { posts.push(r.postDataJSON()); } catch { /* */ } } });
    await page.locator('#ns-date').fill('2099-12-11');
    await page.evaluate(`addSession()`);
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]).toMatchObject({ id: '2099-12-11-fr', capacity: 500, spots: 500, event_kind: 'community', ride_kind: 'fri',
      required_tag_id: null, open_to_all: false, paid_ride: false, needs_approval: true, hide_queue: true, title: null,
      meet_url: FRI_MAP, bike_slots: '{"_time":"06:30 - 07:00","_km":{"f60":60,"f80":80}}' });
    expect(posts[0].price ?? null).toBeNull();
  });

  test('the editor writes no required_tag_id', async ({ page }) => {
    await staffBoot(page);
    await page.waitForFunction(`allSessions().length>0`);
    const writes: string[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/sessions')) writes.push(r.postData() || ''); });
    await page.evaluate(`S.editSessionId='${FR}';S.editSessDate='2099-12-04';S.editSessStatus='open';
      S.editSessTitle='';S.editSessMapUrl='${SAT_MAP}';S.editSessTotal=500;saveSessionEdit()`);
    await expect.poll(() => writes.some((w) => w.includes('required_tag_id')), { timeout: 6000 }).toBe(true);
    const ce = writes.map((w) => JSON.parse(w)).find((w) => 'required_tag_id' in w);
    expect(ce).toMatchObject({ required_tag_id: null, open_to_all: false, needs_approval: true });
    const kind = writes.map((w) => JSON.parse(w)).find((w) => 'ride_kind' in w);
    expect(kind).toMatchObject({ ride_kind: 'fri', paid_ride: false });
  });

  test('its short name and mark, in the announcements, offered to invite only a holder', async ({ page }) => {
    await staffBoot(page);
    await page.waitForFunction('(S.customers||[]).length>0&&(S.customerTags||[]).length>0');
    const s = `allSessions().find(x=>x.id==='${FR}')`;
    expect(await page.evaluate(`[_sessShort(${s}),_sfTheme(${s}),_evClass(${s}),KIND_IC.fri,SESS_MK_IC.fri,_editSeats(${s}),_stockEvName('Friday Ride'),_tkTheme(${s})]`))
      .toEqual(['Friday', 'comm', 'ev-fri', 'bike', 'bike', true, true, 'saturday']);
    expect(await page.evaluate(`[ANN_TYPES.some(x=>x[0]==='fri'),_annWeekSess(_wkSunOf('2099-12-04')).some(x=>x.id==='${FR}'),_annWeekSess(_wkSunOf('2099-12-04')).some(x=>x.id==='2099-12-05')]`))
      .toEqual([true, true, true]);
    const offered = (cid: string) => page.evaluate(`(()=>{S._ivt={cid:'${cid}',bid:'',k:'',q:'',lang:'en'};return _ivtListHtml(S._ivt).includes('data-ivt="${FR}"');})()`);
    expect(await offered('c1')).toBe(true);
    expect(await offered('c2')).toBe(false);
  });
});

test.describe('@staff:tags The Friday Ride tag', () => {
  test('its outlined chip, the mark beside the account\'s name and in a booking\'s menu (no band since bkx 8)', async ({ page }) => {
    await staffBoot(page, { queue_entries: customers.map((c, i) => row(i + 1, c.id, c.name)) });
    await page.waitForFunction('(S.customers||[]).length>0&&(S.customerTags||[]).length>0');
    await page.evaluate(`setStaffTab('customers');S.communityTab='accounts';renderCustomers()`);
    const nameRow = (name: string) => page.locator('#am-cust-rows .am-cust', { has: page.locator('.am-cust-name', { hasText: name }) });
    const chip = nameRow('Faris Friday').locator('.am-chip.tag-brand', { has: page.locator('.tag-svg-fri') });
    await expect(chip).toHaveCount(1);
    await expect(chip).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(chip).toHaveCSS('color', CORAL);
    await expect(chip.locator('.pro-wd')).toHaveText('FRI');
    await expect(chip.locator('svg.fri-ico')).toHaveCount(1);
    const mk = nameRow('Faris Friday').locator('.am-c-nm .fri-mk');
    await expect(mk).toHaveCount(1);
    await expect(mk).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(mk).toHaveCSS('color', CORAL);
    await expect(nameRow('Nora Nobody').locator('.fri-mk')).toHaveCount(0);
    await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${sat.id}';S.sfShowFinished=true;renderStaffQueue()`);
    const tr = page.locator(`#tab-queue .queue-table tbody tr[data-id="q1"]`);
    await expect(tr).toHaveClass(/\bpro-row\b.*\bfri-row\b.*\bpro-nt\b/);
    // bkx 8 (2026-12-08): the row keeps a fixed set of marks and the start edge means only a member; the mark is in the ⋯ summary
    await expect(tr.locator('.fri-mk')).toHaveCount(0);
    await tr.locator('[aria-haspopup="menu"]').first().click();
    const fmk = page.locator('.row-sheet .rmt-chips .fri-mk');
    await expect(fmk).toHaveAttribute('title', 'Friday Ride');
    expect(await tr.locator('td').first().evaluate((el) => getComputedStyle(el).boxShadow)).not.toContain(CORAL);
    expect(await page.evaluate(`_proChips(getQueue().find(e=>e.id==='q1'),1)`)).not.toContain('fri-mk'); // off the printed sheets
    // the dark theme keeps the white plate
    await page.evaluate(`document.documentElement.setAttribute('data-staff-theme','dark')`);
    await expect(fmk).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  });
});

test.describe('@build Friday Ride outside the page', () => {
  test('the passes, the calendar feed and the migration know the kind and keep it from non-holders', async () => {
    expect(readFileSync('functions/api/ics.js', 'utf8')).toContain("const FEED_GATHERS = new Set(['saturday', 'snd96', 'runher', 'vlap', 'farm', 'wed', 'fri', 'rm10k']);");
    expect(readFileSync('functions/api/google-wallet.js', 'utf8')).toContain('fri: "Friday Ride"');
    expect(readFileSync('scripts/wallet/wallet-pass.src.js', 'utf8')).toContain('fri:      { bg: "rgb(194,65,12)", fg: "rgb(255,255,255)", label: "rgb(255,238,229)", venue: "Friday Ride" }');
    expect(readFileSync('functions/api/wallet-pass.js', 'utf8')).toContain('"Friday Ride"');
    const g = readFileSync('supabase/migrations/20261210180000_t100_open_fri_tag.sql', 'utf8'); // 2026-12-10: its tag books it
    expect(g).toContain("raise exception ''The Friday Ride is for Friday Ride tag holders.'' using detail = ''FRI_TAG'';");
    expect(g).toContain("and coalesce(s.ride_kind, '''') not in (''t100r'', ''fri'')");
    expect(g).toContain('grant execute on function public.fri_holder(text, text) to anon, authenticated;');
    const m = readFileSync('supabase/migrations/20261206230000_friday_ride.sql', 'utf8');
    expect(m).toContain("('tag_friday', 'friday', 'Friday Ride', '#c2410c',");
    expect(m).toContain("'paint','wed','ktbus','fri') then s.ride_kind");
    expect(m).toContain("when 'fri' then 'Friday Ride'");
    expect(m).toContain("and (coalesce(x.ride_kind, '') <> 'fri' or coalesce(_member_active(p_id), false)))");
    expect(m).toContain('and s.required_tag_id is null   -- nor a private event');
    expect(m).toContain("AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.id = queue_entries.session_id AND s.ride_kind = 'fri');");
    // the club calendar: its own kind, the tag checked, never featured by default, the ktbus patches kept
    expect(m).toContain("then k.kind in ('yoga', 'defe5k', 'farm', 'ktri', 'paint', 'ktbus')");
    expect(m).toContain('and (s.required_tag_id is null');
    expect(m).toContain("values ('20261206230000', 'friday_ride')");
    expect((m.match(/^\s*(stable )?security definer\s*$/gim) || []).length).toBe(7); // the six functions and volunteer_opportunities
    expect(m).toContain('and s.required_tag_id is null; -- never a private event (the Friday Ride)');
    expect(m.replace(/--.*$/gm, '')).not.toMatch(/\b(drop (table|function|view)|delete from)\b/i);
    const chk = readFileSync('supabase/checks/friday-ride-check.sql', 'utf8').replace(/--.*$/gm, '');
    expect(chk).not.toMatch(/\b(insert|update|delete|alter|create|drop)\b/i);
  });
});
