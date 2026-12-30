import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The staff UI round of 2026-11-30 (the user: "do them all"; the owner said yes to regrouping the rail):
// - Chat, Ask, Badge requests and Testimonials are People's "Community desk" sub-views at /people/<segment>; their old
//   addresses, G-chords and setStaffTab calls still open them, their numbers roll up onto People's rail count, and the
//   rail is 24 entries. New nationalities sits in Membership (it was a group of one).
// - One rail number rule (_railBadge): 99+ above 99, everywhere.
// - The session-kind capability table (KIND_TRAITS): the helpers that read it answer as the hand-listed kinds did.

async function staff(page: Page, path = '/', w = 1280, h = 900) {
  await page.setViewportSize({ width: w, height: h });
  await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [] });
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
  await page.waitForFunction(`S.view==='staff'`);
}
const at = (page: Page) => new URL(page.url()).pathname;
const people = (page: Page) => page.locator('#staff-tab-nav .tab-btn[data-stab="community"]');

test.describe('@staff:shell the rail regrouped (2026-11-30)', () => {
  test('24 entries; Chat, Ask, Badge requests and Testimonials (and since 2026-12-08 the five folded then) are not on the rail but under People, the Store and Care', async ({ page }) => {
    await staff(page);
    const nav = page.locator('#staff-tab-nav');
    const order = await nav.locator('.tab-btn[data-stab]').evaluateAll((b) => b.map((x) => (x as HTMLElement).dataset.stab));
    expect(order).toHaveLength(25); // 25 since 2026-12-29: the Waitlist section went; 26 since 2026-12-12: the Saturday ride under Bookings; 25 since 2026-12-11: Forgot password, a section of its own at the user's asking; // 29 until 2026-12-08 (the owner: "Fold them"): Results and Surveys joined the Community desk, Custom bikes and Merch the Store, Safety feedback Care
    for (const k of ['chat', 'ask', 'badgereq', 'testimonials', 'results', 'surveys', 'custombikes', 'merch', 'safety']) expect(order).not.toContain(k);
    expect(order.slice(order.indexOf('community'), order.indexOf('community') + 3)).toEqual(['community', 'forgotpw', 'market']);
  });

  for (const [old, tab, seg] of [['/chat', 'chat', 'chat'], ['/ask', 'ask', 'ask'], ['/badge-requests', 'badgereq', 'badge-requests'], ['/testimonials', 'testimonials', 'testimonials']]) {
    test(`the old address ${old} opens the view at /people/${seg}, People lit, the desk's tabs under its title`, async ({ page }) => {
      await staff(page, old);
      await page.waitForFunction(`S.staffTab==='${tab}'`);
      await expect.poll(() => at(page)).toBe(`/people/${seg}`);
      await expect(people(page)).toHaveAttribute('aria-current', 'page');
      const desk = page.locator(`#tab-${tab} #ppl-desk-nav`);
      await expect(desk.locator('[data-ppl-desk]')).toHaveCount(6); // Results and Surveys too since 2026-12-08
      await expect(desk.locator(`[data-ppl-desk="${tab}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator(`#tab-${tab} #ppl-grp [data-ppl-grp="desk"]`)).toHaveClass(/active/);
      // the new address opens it too, and a reload stays there
      await page.goto(`/people/${seg}`);
      await page.waitForFunction(`S.view==='staff'&&S.staffTab==='${tab}'`);
      expect(at(page)).toBe(`/people/${seg}`);
    });
  }

  test('a desk tab, the G-chord and setStaffTab move between the views; People opens People', async ({ page }) => {
    await staff(page, '/people/chat');
    await page.waitForFunction(`S.staffTab==='chat'`);
    await page.locator('#tab-chat #ppl-desk-nav [data-ppl-desk="testimonials"]').click();
    await expect.poll(() => at(page)).toBe('/people/testimonials');
    expect(await page.evaluate(`N6U_GO.r`)).toBe('badgereq'); // G R: Badge requests, as before
    await page.evaluate(`setStaffTab(N6U_GO.r)`);
    await expect.poll(() => at(page)).toBe('/people/badge-requests');
    await page.locator('#tab-badgereq #ppl-grp [data-ppl-grp="overview"]').click();
    await expect.poll(() => at(page)).toBe('/people');
    await expect(people(page)).toHaveAttribute('aria-current', 'page');
    // People's own group row: the Community desk last, and no group of one for New nationalities
    const grps = await page.locator('#tab-community #ppl-grp [data-ppl-grp]').evaluateAll((b) => b.map((x) => (x as HTMLElement).dataset.pplGrp));
    expect(grps).toEqual(['overview', 'accounts', 'membership', 'activity', 'tags', 'desk']); // by task since the people round (2026-12-17)
    await page.locator('#tab-community #ppl-grp [data-ppl-grp="membership"]').click();
    await expect(page.locator('#tab-community .ppl-sub .filter-pill')).toHaveText(['Applications', 'Mentorship', 'Badges', 'Titles', 'Members’ page', 'Company challenges']);
    await page.locator('#tab-community #ppl-grp [data-ppl-grp="desk"]').click();
    await expect.poll(() => at(page)).toBe('/people/chat');
  });

  test('the desk\'s numbers roll up onto People on the rail and show on the desk\'s tabs; 99+ above 99', async ({ page }) => {
    await staff(page, '/people/ask');
    await page.waitForFunction(`S.staffTab==='ask'`);
    await page.evaluate(`S._askN=5;S._tsmN=2;S._chsN=0;S._bdrRows=[];S._flags=[];_pplRailSync()`);
    const badge = people(page).locator('.tab-badge');
    await expect(badge).toHaveText('7');
    await expect(badge).toHaveAttribute('title', 'Ask: 5 waiting for approval · Testimonials: 2 waiting for review');
    await expect(page.locator('#ppl-desk-nav [data-ppl-desk="ask"]')).toHaveText('Ask 5');
    await expect(page.locator('#ppl-desk-nav [data-ppl-desk="testimonials"]')).toHaveText('Testimonials 2');
    await expect(page.locator('#ppl-desk-nav [data-ppl-desk="chat"]')).toHaveText('Chat');
    await expect(page.locator('#ppl-grp [data-ppl-grp="desk"]')).toHaveText('Community desk 7');
    await page.evaluate(`S._chsN=150;_chsRailSync()`);
    await expect(badge).toHaveText('99+');
    expect(await page.evaluate(`[_railBadge(0,'x'),_railBadge(99,'x').includes('>99<'),_railBadge(100,'x').includes('>99+<')]`)).toEqual(['', true, true]);
    // the sections still on the rail use the same rule
    await page.evaluate(`S._crN=120;_crRailSync()`);
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="care"] .tab-badge')).toHaveText('99+');
  });
});

// The second fold (2026-12-08, the owner: "Fold them"): Custom bikes and Merch are views of the Store, Safety feedback a view
// of Care, Results and Surveys views of People's Community desk. Section ids, rights and old addresses are unchanged.
test.describe('@staff:shell the rail folded again (2026-12-08)', () => {
  for (const [old, tab, now, parent] of [['/custom-bikes', 'custombikes', '/store/custom-bikes', 'store'], ['/merch-orders', 'merch', '/store/merch', 'store'], ['/safety', 'safety', '/care/safety', 'care']]) {
    test(`the old address ${old} opens the view at ${now}, ${parent} lit, the fold's row under its title`, async ({ page }) => {
      await staff(page, old);
      await page.waitForFunction(`S.staffTab==='${tab}'`);
      await expect.poll(() => at(page)).toBe(now);
      await expect(page.locator(`#staff-tab-nav .tab-btn[data-stab="${parent}"]`)).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('#staff-tab-nav .tab-btn[aria-current="page"]')).toHaveCount(1);
      const row = page.locator(`#tab-${tab} .sec-fold`);
      await expect(row.locator(`[data-fold-tab="${tab}"]`)).toHaveAttribute('aria-pressed', 'true');
      await page.goto(now); // the new address opens it too
      await page.waitForFunction(`S.view==='staff'&&S.staffTab==='${tab}'`);
      expect(at(page)).toBe(now);
    });
  }
  for (const [old, tab, seg] of [['/race-results', 'results', 'race-results'], ['/surveys', 'surveys', 'surveys']]) {
    test(`the old address ${old} opens the view at /people/${seg}, on the Community desk`, async ({ page }) => {
      await staff(page, old);
      await page.waitForFunction(`S.staffTab==='${tab}'`);
      await expect.poll(() => at(page)).toBe(`/people/${seg}`);
      await expect(people(page)).toHaveAttribute('aria-current', 'page');
      await expect(page.locator(`#tab-${tab} #ppl-desk-nav [data-ppl-desk="${tab}"]`)).toHaveAttribute('aria-pressed', 'true');
      await page.goto(`/people/${seg}`);
      await page.waitForFunction(`S.view==='staff'&&S.staffTab==='${tab}'`);
      expect(at(page)).toBe(`/people/${seg}`);
    });
  }

  test('the rows move between a section and its views; the numbers roll up onto the Store and Care', async ({ page }) => {
    await staff(page, '/care');
    await page.waitForFunction(`S.staffTab==='care'`);
    await expect(page.locator('#tab-care .sec-fold [data-fold-tab]')).toHaveText(['Care', 'Safety feedback']);
    await page.locator('#tab-care .sec-fold [data-fold-tab="safety"]').click();
    await expect.poll(() => at(page)).toBe('/care/safety');
    await page.evaluate(`S._crN=2;S._sfsN=3;_sfsRailSync()`);
    const care = page.locator('#staff-tab-nav .tab-btn[data-stab="care"] .tab-badge');
    await expect(care).toHaveText('5');
    await expect(care).toHaveAttribute('title', '2 new cases · Safety feedback: 3 new');
    await expect(page.locator('#tab-safety .sec-fold [data-fold-tab]')).toHaveText(['Care 2', 'Safety feedback 3']);
    await page.locator('#tab-safety .sec-fold [data-fold-tab="care"]').click();
    await expect.poll(() => at(page)).toBe('/care');
    // the Store: its own page offers the two views, and their numbers count on its rail button
    await page.evaluate(`S._storeReady=true;S._storeMode='full';setStaffTab('store')`);
    await page.waitForFunction(`S.staffTab==='store'`);
    await expect(page.locator('#tab-store .sto-grp [data-fold-tab]')).toHaveText(['Custom bikes', 'Merch']); // at the end of the Store's group row
    await page.evaluate(`S._stoWaitN=0;S._mrcN=4;S._cbkN=1;_mrcRailSync()`);
    const store = page.locator('#staff-tab-nav .tab-btn[data-stab="store"] .tab-badge').first();
    await expect(store).toHaveText('5');
    await expect(store).toHaveAttribute('title', 'Custom bikes: 1 new · Merch: 4 waiting for a check');
    await expect(page.locator('#tab-store .sto-grp [data-fold-tab]')).toHaveText(['Custom bikes 1', 'Merch 4']);
    await page.locator('#tab-store .sto-grp [data-fold-tab="merch"]').click();
    await expect.poll(() => at(page)).toBe('/store/merch');
    await expect(page.locator('#tab-merch .sec-fold [data-fold-tab]')).toHaveText(['Store', 'Custom bikes 1', /^Merch/]); // Merch's own read sets its number again
    await page.evaluate(`setStaffTab('custombikes')`); // a bell line, a G-chord or a link from another section: as before
    await expect.poll(() => at(page)).toBe('/store/custom-bikes');
  });

  test('rights go by the view\'s own section: Merch without the Store, Safety feedback without Care, and neither without its own', async ({ page }) => {
    await staff(page, '/');
    // an account limited to Bookings and Merch (Safety feedback comes with Bookings: _modIds)
    await page.evaluate(`S._storeReady=true;S._storeMode='full';S._myView=_modIds(['queue','merch']);S._myEdit=S._myView;renderStaffTabs();`);
    const shown = () => page.locator('#staff-tab-nav .tab-btn[data-stab]').evaluateAll((b) => b.filter((x) => (x as HTMLElement).style.display !== 'none').map((x) => (x as HTMLElement).dataset.stab));
    const rail = await shown();
    expect(rail).toContain('store'); // the Store's button stands for Merch
    expect(rail).toContain('care'); // and Care's for Safety feedback
    expect(await page.evaluate(`[_deskTabOk('store'),_deskTabOk('merch'),_deskTabOk('custombikes'),_deskTabOk('care'),_deskTabOk('safety')]`)).toEqual([false, true, false, false, true]);
    await page.locator('#staff-tab-nav .tab-btn[data-stab="store"]').click();
    await page.waitForFunction(`S.staffTab==='merch'`);
    await expect.poll(() => at(page)).toBe('/store/merch');
    await expect(page.locator('#tab-merch .sec-fold')).toHaveCount(0); // one view alone: no row, nothing else of the Store
    await page.evaluate(`setStaffTab('store')`);
    expect(await page.evaluate(`S.staffTab`)).toBe('merch');
    await page.evaluate(`setStaffTab('custombikes')`);
    expect(await page.evaluate(`S.staffTab`)).not.toBe('custombikes');
    await page.locator('#staff-tab-nav .tab-btn[data-stab="care"]').click();
    await page.waitForFunction(`S.staffTab==='safety'`);
    await expect(page.locator('#tab-safety .sec-fold')).toHaveCount(0);
    // the Store without Merch or Custom bikes: no view offered, and their addresses do not open them
    await page.evaluate(`S._myView=['store'];S._myEdit=['store'];setStaffTab('store')`);
    await page.waitForFunction(`S.staffTab==='store'`);
    await expect(page.locator('#tab-store [data-fold-tab]')).toHaveCount(0);
    expect(await shown()).toEqual(['store', 'reports', 'settings']);
    await page.evaluate(`setStaffTab('merch')`);
    expect(await page.evaluate(`S.staffTab`)).toBe('store');
    // People's desk: Results alone
    await page.evaluate(`S._myView=['results'];S._myEdit=[];setStaffTab('community')`);
    await page.waitForFunction(`S.staffTab==='results'`);
    await expect.poll(() => at(page)).toBe('/people/race-results');
    expect(await shown()).toEqual(['community', 'reports', 'settings']);
  });

  test('Ctrl K names a folded view under its section and opens it', async ({ page }) => {
    await staff(page, '/');
    const names = await page.evaluate(`_n6tCmds().filter(c=>c.k==='gsKindGo'&&!c.sub).map(c=>c.l)`) as string[];
    for (const l of ['Store › Custom bikes', 'Store › Merch', 'Care › Safety feedback', 'People › Results', 'People › Surveys', 'People › Chat']) expect(names).toContain(l);
    await page.evaluate(`_n6tCmd('go','merch')`);
    await expect.poll(() => at(page)).toBe('/store/merch');
  });
});

test.describe('@staff:sessions the session-kind capability table (2026-11-30)', () => {
  test('the helpers read KIND_TRAITS and answer as the hand-listed kinds did', async ({ page }) => {
    await staff(page);
    const diff = await page.evaluate(`(()=>{
      const kinds=['saturday','jcc','petromin','wed','swim','workshop','event','snd96','runher','vlap','arena','defe5k','blood','yoga','farm','ktri','paint','testride'];
      const row=k=>k==='jcc'?{id:'x',event_kind:'jcc'}:k==='snd96'?{id:'x',event_kind:'community',ride_kind:'snd96'}:{id:'x',event_kind:'community',ride_kind:k==='saturday'?null:k,needs_approval:false,price:40};
      // the rules as they were written before the table (dceaf5e1)
      const old={
        noGroupAdd:k=>['saturday','runher','defe5k','blood','swim','yoga','ktri','paint','vlap','arena'].includes(k),
        noWalkin:k=>['swim','saturday','runher','defe5k','blood','vlap','arena'].includes(k),
        noAddRider:k=>['petromin','jcc','blood'].includes(k),
        deskParty:k=>k==='paint',race:k=>k==='vlap'||k==='arena',
        editSeats:k=>['event','yoga','paint','wed','vlap','arena','runher','defe5k','blood'].includes(k),
        ownPrice:k=>['event','vlap','arena','paint'].includes(k),
        ownTitle:k=>['petromin','swim','workshop','runher','vlap','arena','defe5k','event','snd96','blood','yoga','farm','ktri','paint','wed'].includes(k),
      };
      const now={noGroupAdd:s=>_noGroupAdd(s),noWalkin:s=>_noWalkin(s),noAddRider:s=>_noAddRider(s),deskParty:s=>_deskParty(s),race:s=>_isRace(s),
        editSeats:s=>_editSeats(s),ownPrice:s=>_evSeatPrice(s)!==null,ownTitle:s=>_kindHas(_rideKind(s),'ownTitle')};
      const out=[];
      kinds.forEach(k=>{const s=row(k);if(_rideKind(s)!==k)out.push('kind '+k+' read as '+_rideKind(s));Object.keys(old).forEach(f=>{if(!!now[f](s)!==old[f](k))out.push(f+' '+k);});});
      ['_noGroupAdd','_noWalkin','_noAddRider','_deskParty','_isRace','_editSeats'].forEach(f=>{if(globalThis[f](null))out.push(f+' null');});
      if(_evSeatPrice(null)!==null)out.push('_evSeatPrice null');
      return out;
    })()`);
    expect(diff).toEqual([]);
  });
});
