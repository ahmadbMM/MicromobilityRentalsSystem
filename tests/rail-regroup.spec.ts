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
  test('26 entries (Results, 2026-12-01, keeps its own, after the Marketplace; Custom bikes, 2026-12-01, after the Store); Chat, Ask, Badge requests and Testimonials are not on the rail but under People', async ({ page }) => {
    await staff(page);
    const nav = page.locator('#staff-tab-nav');
    const order = await nav.locator('.tab-btn[data-stab]').evaluateAll((b) => b.map((x) => (x as HTMLElement).dataset.stab));
    expect(order).toHaveLength(29); // Surveys (2026-12-08), after Results; Care (2026-12-03), after Safety feedback; Merch (2026-12-02), after Custom bikes
    for (const k of ['chat', 'ask', 'badgereq', 'testimonials']) expect(order).not.toContain(k);
    expect(order.slice(order.indexOf('community'), order.indexOf('community') + 4)).toEqual(['community', 'market', 'results', 'surveys']);
  });

  for (const [old, tab, seg] of [['/chat', 'chat', 'chat'], ['/ask', 'ask', 'ask'], ['/badge-requests', 'badgereq', 'badge-requests'], ['/testimonials', 'testimonials', 'testimonials']]) {
    test(`the old address ${old} opens the view at /people/${seg}, People lit, the desk's tabs under its title`, async ({ page }) => {
      await staff(page, old);
      await page.waitForFunction(`S.staffTab==='${tab}'`);
      await expect.poll(() => at(page)).toBe(`/people/${seg}`);
      await expect(people(page)).toHaveAttribute('aria-current', 'page');
      const desk = page.locator(`#tab-${tab} #ppl-desk-nav`);
      await expect(desk.locator('[data-ppl-desk]')).toHaveCount(4);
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
    expect(grps).toEqual(['overview', 'accounts', 'membership', 'recognition', 'activity', 'more', 'desk']);
    await page.locator('#tab-community #ppl-grp [data-ppl-grp="membership"]').click();
    await expect(page.locator('#tab-community .ppl-sub .filter-pill')).toHaveText(['Applications', 'Birthdays', 'Mentorship', 'New nationalities']);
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
    await page.evaluate(`S._sfsN=120;_sfsRailSync()`);
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="safety"] .tab-badge')).toHaveText('99+');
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
