import { readFileSync } from 'node:fs';
import { test, expect, type Page, type Request } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// Badges staff give (2026-09-29). Staff give a rider a badge from their row in Accounts (with a note
// the rider reads) or to everyone who rode a ride from Community > Badges, and take one back on a
// second tap. Admins make badges from the app's drawn icons and eight colours: no badge is an emoji
// (the owner). The rider sees the badges staff gave first on their account page, and a new one
// pops up once. All Supabase traffic is stubbed.

const EMOJI = /\p{Extended_Pictographic}/u;
const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
// Three days back, but never the Defe ride's day: a done ride in session 2026-10-24 earns Rode with Defe
// (DEFE_RIDE_IDS), and its pop-up came before the one these specs wait for (red on 2026-10-27 only).
const P1 = day(-3) === '2026-10-24' ? day(-4) : day(-3), OLD = day(-60);
const slots = JSON.stringify({ _time: '21:00 - 23:00', _total: 40 });
const sessions = [
  { id: P1, day: 'Friday', session_date: P1, capacity: 40, status: 'closed', created_at: 0, bike_slots: slots },
  { id: OLD, day: 'Monday', session_date: OLD, capacity: 40, status: 'closed', created_at: 1, bike_slots: slots },
];
const customers = [
  { id: 'c1', name: 'Lina Haddad', email: 'lina.haddad@gmail.com', phone: '+966551876215', gender: 'female', created_at: '2026-06-10T09:00:00Z' },
  { id: 'c2', name: 'Omar Saleh', email: 'omar.saleh@gmail.com', phone: '+966551876216', gender: 'male', created_at: '2026-06-11T09:00:00Z' },
  { id: 'c3', name: 'Sara Nabil', email: 'sara.nabil@gmail.com', phone: '+966551876217', gender: 'female', created_at: '2026-06-12T09:00:00Z' },
];
const row = (id: string, session: string, qn: number, name: string, customer_id: string | null, status: string, paid = false) => ({
  id, session_id: session, session_day: 'Friday', session_date: session, queue_num: qn, name, phone: '0551112222',
  customer_id, status, paid, type_preference: 'Road', price: 115, walk_in: !customer_id, registered_at: '2026-09-01T10:00:00Z',
});
// The rider's own finished ride, already rated: an unrated one from RATE_FROM (2026-10-03) on opens the
// forced rating gate over the page, and P1 (three days back) reached that date on 2026-10-06.
const rated = <T extends object>(r: T) => ({ ...r, rating_detail: { form: 'rental', s: { service: 10, bike: 10, experience: 10 } } });
const queue_entries = [
  row('q1', P1, 2, 'Lina Haddad', 'c1', 'done', true),
  row('q2', P1, 3, 'Omar Saleh', 'c2', 'done', true),
  row('q3', P1, 4, 'Sara Nabil', 'c3', 'noshow'),
  row('q4', P1, 5, 'Walk Person', null, 'done', true),
  row('q5', OLD, 2, 'Sara Nabil', 'c3', 'done', true), // outside the 30 days
];
const badges = [
  { id: 'bd_first_lap', slug: 'first_lap', icon: 'flag', color: 'green', name: 'First Lap', description: 'Completed your first circuit ride', system: true, auto: true, retired: false, sort: 100 },
  { id: 'bd_marshal', slug: 'marshal', icon: 'shield', color: 'orange', name: 'Marshal', description: 'Led or swept a group ride', system: true, auto: false, retired: false, sort: 10 },
  { id: 'bd_champion', slug: 'champion', icon: 'trophy', color: 'gold', name: 'Champion', description: 'Won a challenge', system: true, auto: false, retired: false, sort: 60 },
  { id: 'bd_cnight', slug: 'bd_cnight', icon: 'moon', color: 'purple', name: 'Night Owl', name_ar: 'بومة الليل', description: 'Rode a late ride', system: false, auto: false, retired: false, sort: 500 },
];
const customer_badges = [
  { customer_id: 'c2', badge_id: 'bd_champion', note: 'Won the sprint', session_id: null, awarded_by: 'Malik', awarded_at: '2026-09-20T18:00:00Z' },
];

async function staff(page: Page, fx: Fixtures = {}) {
  await stubSupabase(page, { sessions, customers, queue_entries, bikes: [], tags: [], customer_tags: [], staff_options: [], badges, customer_badges, ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S.staffRole='admin'`);
}
// Accounts are the Customers section's since 2026-10-07; Badges stay in Community.
const community = async (page: Page, tab: string) => {
  await page.evaluate(tab === 'accounts' ? `setStaffTab('customers');S.communityTab='accounts';renderCustomers()` : `setStaffTab('community');S.communityTab='${tab}';renderCommunity()`);
  await page.waitForFunction('S._bdgAt>0&&!S._bdgBusy');
};
const writes = (page: Page, table: string) => {
  const out: Request[] = [];
  page.on('request', (r) => { if (r.method() !== 'GET' && new URL(r.url()).pathname.endsWith('/rest/v1/' + table)) out.push(r); });
  return out;
};
const modal = (page: Page) => page.locator('#confirm-modal .bdg-dlg');

test.describe('@staff:community badges', () => {
  test('a rider\'s Badges dialog gives a badge with a note, and takes one back on the second tap', async ({ page }) => {
    await staff(page);
    await community(page, 'accounts');
    const sent = writes(page, 'customer_badges');
    const lina = page.locator('#am-cust-rows .am-row[data-cust="c1"]');
    await lina.locator('.rq-more').click(); // in the row's ⋯ since ui30
    await page.locator('.row-sheet .pay-menu-opt', { hasText: 'Badges' }).click();
    await expect(modal(page)).toContainText('Badges · Lina Haddad');
    // First Lap is hers by riding: listed as held, not offered.
    await expect(modal(page).locator('.bdg-list')).toContainText('First Lap');
    await expect(modal(page).locator('.bdg-list')).toContainText('Earned by riding');
    await expect(modal(page).locator('.bdg-pick')).toHaveText(['Marshal', 'Champion', 'Night Owl']);
    await expect(modal(page).locator('.bdg-pick svg.bdg-m')).toHaveCount(3);

    // Each badge's "i" opens what it means and how it is earned under it; a second tap closes it.
    const info = modal(page).locator('.bdg-pickw', { hasText: 'Marshal' }).getByRole('button', { name: 'About the Marshal badge' });
    await info.click();
    await expect(modal(page).locator('.bdg-info')).toContainText('Marshals keep a race safe and running');
    await expect(modal(page).locator('.bdg-info .bdg-info-how')).toContainText('Led or swept a group ride');
    await expect(modal(page).getByRole('button', { name: 'About the Marshal badge' })).toHaveAttribute('aria-expanded', 'true');
    await modal(page).getByRole('button', { name: 'About the First Lap badge' }).click(); // a held one has its own
    await expect(modal(page).locator('.bdg-info')).toHaveCount(1);
    await expect(modal(page).locator('.bdg-info')).toContainText('Every rider\'s story starts with one lap');
    await modal(page).getByRole('button', { name: 'About the First Lap badge' }).click();
    await expect(modal(page).locator('.bdg-info')).toHaveCount(0);
    await modal(page).locator('.bdg-pick', { hasText: 'Marshal' }).click();
    await expect(modal(page).locator('.bdg-pick.on')).toHaveText('Marshal');
    await modal(page).locator('#bdg-note').fill('Swept the Friday ride');
    await modal(page).getByRole('button', { name: 'Give badge' }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].postDataJSON()).toMatchObject([{ customer_id: 'c1', badge_id: 'bd_marshal', note: 'Swept the Friday ride', awarded_by: 'Spec Staff' }]);
    await expect(modal(page).locator('.bdg-list')).toContainText('Swept the Friday ride');
    await expect(modal(page).locator('.bdg-pick', { hasText: 'Marshal' })).toHaveCount(0);
    await expect(lina.locator('.am-c-tags .bdg-m')).toHaveCount(0); // the tags column shows tags only (2026-10-11)
    expect(await page.evaluate('(S.undoStack.at(-1)||{}).label')).toBe('Badge given: Marshal to Lina Haddad');

    // Take back asks once more on the same button; only the second tap writes.
    const take = modal(page).locator('.bdg-item', { hasText: 'Marshal' }).getByRole('button', { name: 'Take back' });
    await take.click();
    await expect(modal(page).locator('.bdg-item', { hasText: 'Marshal' }).locator('.btn-red')).toHaveText('Take it back?');
    expect(sent.length).toBe(1);
    await modal(page).locator('.bdg-item', { hasText: 'Marshal' }).locator('.btn-red').click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1].method()).toBe('DELETE');
    expect(sent[1].url()).toContain('customer_id=eq.c1');
    expect(sent[1].url()).toContain('badge_id=eq.bd_marshal');
    await expect(modal(page).locator('.bdg-pick', { hasText: 'Marshal' })).toHaveCount(1);
    expect(EMOJI.test(await modal(page).innerText())).toBe(false);
  });

  test('several badges are picked at once and given in one write, with one undo', async ({ page }) => {
    await staff(page);
    await community(page, 'accounts');
    const sent = writes(page, 'customer_badges');
    await page.locator('#am-cust-rows .am-row[data-cust="c1"] .rq-more').click();
    await page.locator('.row-sheet .pay-menu-opt', { hasText: 'Badges' }).click();
    await modal(page).locator('.bdg-pick', { hasText: 'Marshal' }).click();
    await modal(page).locator('.bdg-pick', { hasText: 'Night Owl' }).click();
    await modal(page).locator('.bdg-pick', { hasText: 'Champion' }).click();
    await modal(page).locator('.bdg-pick', { hasText: 'Champion' }).click(); // a second tap takes it out again
    await expect(modal(page).locator('.bdg-pick.on')).toHaveText(['Marshal', 'Night Owl']);
    await expect(modal(page).locator('.bdg-desc')).toHaveCount(0); // one badge's line only when one is picked
    await modal(page).locator('#bdg-note').fill('Great night');
    await modal(page).getByRole('button', { name: 'Give badges', exact: true }).click();
    await expect.poll(() => sent.length).toBe(1);
    const body = sent[0].postDataJSON() as { badge_id: string; note: string }[];
    expect(body.map((x) => x.badge_id).sort()).toEqual(['bd_cnight', 'bd_marshal']);
    expect(body.every((x) => x.note === 'Great night')).toBe(true);
    await expect(modal(page).locator('.bdg-pick')).toHaveText(['Champion']);
    await expect(modal(page).locator('.bdg-pick.on')).toHaveCount(0);
    expect(await page.evaluate('(S.undoStack.at(-1)||{}).label')).toBe('Badges given: Marshal, Night Owl to Lina Haddad');
  });

  test('Community > Badges lists holders, gives to everyone who rode a ride, and an admin\'s new badge is drawn', async ({ page }) => {
    await staff(page);
    await community(page, 'badges');
    const tab = page.locator('#tab-community');
    await expect(tab.locator('.bdg-row')).toHaveCount(4);
    const champ = tab.locator('.bdg-row[data-badge="bd_champion"]');
    await expect(champ).toContainText(/\b1 holder\b/);
    await champ.getByRole('button', { name: 'Holders' }).click();
    await expect(champ.locator('.bdg-hold')).toContainText('Omar Saleh');
    await expect(champ.locator('.bdg-hold')).toContainText('Won the sprint');

    // Give to a ride: the accounts checked in on it (done), not the no-show, not a walk-in.
    const sent = writes(page, 'customer_badges');
    const marshal = tab.locator('.bdg-row[data-badge="bd_marshal"]');
    await marshal.getByRole('button', { name: 'Give to a ride', exact: true }).click();
    await expect(marshal.locator('#bdg-ride option')).toHaveCount(1); // the old ride is past the 30 days
    await marshal.locator('#bdg-rnote').fill('National Day ride');
    await marshal.getByRole('button', { name: 'Give to 2 riders' }).click();
    await expect.poll(() => sent.length).toBe(1);
    const rows = sent[0].postDataJSON() as Record<string, unknown>[];
    expect(rows.map((r) => r.customer_id).sort()).toEqual(['c1', 'c2']);
    expect(rows.every((r) => r.session_id === P1 && r.badge_id === 'bd_marshal' && r.note === 'National Day ride')).toBe(true);
    expect(sent[0].headers()['prefer']).toContain('resolution=ignore-duplicates');
    await expect(marshal).toContainText('2 holders');

    // Champion: Omar holds it already, so only Lina is left to give it to.
    await champ.getByRole('button', { name: 'Give to a ride', exact: true }).click();
    await expect(champ.getByRole('button', { name: 'Give to 1 rider' })).toBeVisible();

    // A new badge: an icon from the set and a colour, never an emoji.
    const made = writes(page, 'badges');
    await tab.getByRole('button', { name: '+ New badge' }).click();
    const form = tab.locator('.bdg-form');
    // The choices are named in the staff language (2026-10-05), not by their code names.
    await form.locator('.bdg-ico').nth(await page.evaluate(`Object.keys(BDG_GLYPH).indexOf('bolt')`) as number).click();
    await form.getByRole('button', { name: 'Teal', exact: true }).click();
    await form.locator('#bdg-f-name').fill('Night Rider');
    await form.locator('#bdg-f-name_ar').fill('راكب الليل');
    await expect(form.locator('.bdg-preview svg.bdg-m.bdc-teal')).toHaveCount(1);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => made.length).toBe(1);
    expect(made[0].postDataJSON()).toMatchObject({ icon: 'bolt', color: 'teal', name: 'Night Rider', name_ar: 'راكب الليل' });
    expect(String((made[0].postDataJSON() as Record<string, unknown>).slug)).toMatch(/^bd_c[a-z0-9]+$/);
    await expect(tab.locator('.bdg-row')).toHaveCount(5);
    expect(EMOJI.test(await tab.innerText())).toBe(false);

    // Front desk give and take back, but do not make or edit badges.
    await page.evaluate(`S.staffRole='frontdesk';renderCommunity()`);
    await expect(tab.getByRole('button', { name: '+ New badge' })).toHaveCount(0);
    await expect(tab.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await expect(tab.getByRole('button', { name: 'Give to a ride', exact: true }).first()).toBeVisible();
  });

  test('an account\'s badges show in its history window and its editor, and open the Badges dialog (the owner, 2026-10-09)', async ({ page }) => {
    await staff(page);
    await community(page, 'accounts');
    // Omar: Champion given, First Lap earned by riding.
    await page.evaluate(`openAccountHistory('c2')`);
    await page.locator('#cust-modal .ah-tabs button', { hasText: 'Badges' }).click(); // the window opens on the account and its wallet
    const hist = page.locator('#cust-modal .bdg-strip');
    await expect(hist.locator('.bdg-chip')).toHaveText(['Champion · Level 1 of 5', 'First Lap · Level 1 of 4']); // a ladder: its top level held
    await expect(hist.locator('.bdg-chip svg.bdg-m')).toHaveCount(2);
    await hist.locator('.bdg-chip', { hasText: 'Champion' }).click();
    await expect(modal(page)).toContainText('Badges · Omar Saleh');
    await modal(page).locator('.bdg-pick', { hasText: 'Marshal' }).click();
    await modal(page).getByRole('button', { name: 'Give badge' }).click();
    await expect(hist.locator('.bdg-chip')).toHaveText(['Marshal · Level 1 of 5', 'Champion · Level 1 of 5', 'First Lap · Level 1 of 4']); // painted again in place
    await modal(page).locator('.bdg-foot').getByRole('button', { name: 'Close' }).click();
    await page.evaluate(`closeCustomerProfile()`);
    // The editor: the same section, under the tags; Sara's one is First Lap, from her ride two months back.
    await page.evaluate(`showEditCustomerModal('c3')`);
    const ed = page.locator('#new-acct-modal .bdg-strip');
    await expect(ed.locator('.bdg-chip')).toHaveText(['First Lap · Level 1 of 4']);
    await ed.getByRole('button', { name: 'Give a badge' }).click();
    await expect(modal(page)).toContainText('Badges · Sara Nabil');
    expect(EMOJI.test(await ed.innerText())).toBe(false);
  });

  test('a ladder level held brings the levels under it: T100 gives the T100 Sprint, never the run (the owner, 2026-10-09; the races of 2026-12-30)', async ({ page }) => {
    const race = ['t100', 't100_sprint', 't100_run'].map((k, i) => ({ id: 'bd_' + k, slug: k, icon: k, color: 'gold', name: k + ' Finisher', system: true, auto: false, retired: false, sort: 75 + i }));
    await staff(page, { badges: [...badges, ...race], customer_badges: [...customer_badges, { customer_id: 'c1', badge_id: 'bd_t100', note: null, session_id: null, awarded_by: 'Malik', awarded_at: '2026-10-08T18:00:00Z' }] });
    await community(page, 'accounts');
    await page.evaluate(`openAccountHistory('c1')`);
    // The window builds only the part on show (People round 2026-12-17): the badges are drawn when their tab is picked.
    await page.locator('#cust-modal .ah-tabs button', { hasText: 'Badges' }).click();
    // The strip shows the ladder once, at its top level; First Lap is a ladder of four.
    await expect(page.locator('#cust-modal .bdg-strip .bdg-chip')).toHaveText([/T100 Finisher · Level 2 of 2$/, 'First Lap · Level 1 of 4']);
    await page.locator('#cust-modal .bdg-strip .bdg-chip').first().click();
    const list = modal(page).locator('.bdg-list');
    await expect(list.locator('.bdg-item', { hasText: 'T100 Sprint Finisher' })).toContainText('Comes with a higher level');
    await expect(list.locator('.bdg-item', { hasText: 'T100 Run Finisher' })).toHaveCount(0);
    await expect(list.locator('.bdg-item', { hasText: 'T100 Sprint Finisher' }).getByRole('button', { name: 'Take back' })).toHaveCount(0); // nothing stored to take back
    await expect(modal(page).locator('.bdg-pick', { hasText: /T100 (Sprint )?Finisher/ })).toHaveCount(0); // held already, neither offered
    await expect(modal(page).locator('.bdg-pick', { hasText: 'T100 Run Finisher' })).toHaveCount(1); // the run is a race of its own
    await modal(page).locator('.bdg-foot').getByRole('button', { name: 'Close' }).click();
    await page.evaluate(`closeCustomerProfile()`);
    // Community > Badges counts her as a holder of every level, and says which level each row is.
    await community(page, 'badges');
    const spr = page.locator('.bdg-row[data-badge="bd_t100_sprint"]');
    await expect(spr).toContainText('Level 1 of 2');
    await expect(spr).toContainText('1 holder');
    await spr.getByRole('button', { name: 'Holders' }).click();
    await expect(spr.locator('.bdg-hold')).toContainText('Comes with a higher level');
    expect(await page.evaluate(`[..._bdgAllHolders(_bdgById('bd_t100_sprint'))]`)).toEqual(['c1']);
  });

  test('giving a ladder level gives the levels under it too, and its Undo takes them all back (the owner, 2026-11-06)', async ({ page }) => {
    const race = ['t100', 't100_sprint', 't100_run'].map((k, i) => ({ id: 'bd_' + k, slug: k, icon: k, color: 'gold', name: k + ' Finisher', system: true, auto: false, retired: false, sort: 75 + i }));
    await staff(page, { badges: [...badges, ...race], customer_badges });
    await community(page, 'accounts');
    const sent = writes(page, 'customer_badges');
    await page.locator('#am-cust-rows .am-row[data-cust="c1"] .rq-more').click();
    await page.locator('.row-sheet .pay-menu-opt', { hasText: 'Badges' }).click();
    await modal(page).locator('.bdg-pick', { hasText: 'T100 Finisher' }).click();
    await modal(page).locator('#bdg-note').fill('Jeddah');
    await modal(page).getByRole('button', { name: 'Give badge' }).click();
    await expect.poll(() => sent.length).toBe(1);
    // The Sprint goes in with it, as a row of its own.
    const rows = sent[0].postDataJSON() as Record<string, unknown>[];
    expect(rows.map((r) => r.badge_id)).toEqual(['bd_t100', 'bd_t100_sprint']);
    expect(rows[1]).toMatchObject({ customer_id: 'c1', note: 'Jeddah', awarded_by: 'Spec Staff' });
    const spr = modal(page).locator('.bdg-list .bdg-item', { hasText: 'T100 Sprint Finisher' });
    await expect(spr).not.toContainText('Comes with a higher level');
    await expect(spr.getByRole('button', { name: 'Take back' })).toHaveCount(1); // stored now: it stays if T100 is taken back
    await page.evaluate('S.undoStack.at(-1).fn()');
    await expect.poll(() => sent.length).toBe(3);
    expect(sent.slice(1).map((r) => [r.method(), new URL(r.url()).searchParams.get('badge_id')])).toEqual([['DELETE', 'eq.bd_t100'], ['DELETE', 'eq.bd_t100_sprint']]);
    await expect.poll(() => page.evaluate(`S.custBadges.filter(x=>x.customer_id==='c1').filter(x=>/t100/.test(x.badge_id)).length`)).toBe(0);
  });

  test('an unpaid returned ride earns nothing in the dialog', async ({ page }) => {
    await staff(page, { queue_entries: queue_entries.map((q) => (q.id === 'q1' ? { ...q, paid: false } : q)) });
    await community(page, 'accounts');
    await page.locator('#am-cust-rows .am-row[data-cust="c1"] .rq-more').click();
    await page.locator('.row-sheet .pay-menu-opt', { hasText: 'Badges' }).click();
    await expect(modal(page).locator('.bdg-list')).not.toContainText('Earned by riding');
  });

  test('Give to a rider finds an account by name or mobile and gives it there, with the note', async ({ page }) => {
    await staff(page);
    await community(page, 'badges');
    const sent = writes(page, 'customer_badges');
    const row = page.locator('.bdg-row[data-badge="bd_marshal"]');
    await row.getByRole('button', { name: 'Give to a rider' }).click();
    const box = row.getByLabel('Find a rider');
    await box.fill('0551876216'); // Omar's mobile typed the local way
    await expect(row.locator('#bdg-rider-res .bdg-hold')).toHaveCount(1);
    await expect(row.locator('#bdg-rider-res')).toContainText('Omar Saleh');
    await expect(box).toBeFocused();
    await box.fill('lina');
    await row.getByLabel('Note for the rider', { exact: false }).fill('Swept Friday');
    await row.locator('#bdg-rider-res .bdg-hold[data-cust="c1"]').getByRole('button', { name: 'Give badge' }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].postDataJSON()).toMatchObject([{ customer_id: 'c1', badge_id: 'bd_marshal', note: 'Swept Friday' }]);
    await expect.poll(() => page.evaluate(`(S.custBadges||[]).some(x=>x.customer_id==='c1'&&x.badge_id==='bd_marshal')`)).toBe(true);
    // Champion is Omar's already: he is listed as holding it, with nothing to press.
    await page.locator('.bdg-row[data-badge="bd_champion"]').getByRole('button', { name: 'Give to a rider' }).click();
    const ch = page.locator('.bdg-row[data-badge="bd_champion"]');
    await ch.getByLabel('Find a rider').fill('omar');
    await expect(ch.locator('#bdg-rider-res')).toContainText('Has it');
    await expect(ch.locator('#bdg-rider-res button')).toHaveCount(0);
    await expect(page.locator('.bdg-row[data-badge="bd_marshal"] #bdg-rider-res')).toHaveCount(0); // one panel at a time
  });

  test('every staffer gives any badge, one earned by riding included (the owner, 2026-10-12)', async ({ page }) => {
    await staff(page);
    await community(page, 'badges');
    await expect(page.locator('.bdg-row[data-badge="bd_first_lap"]')).toContainText('Earned by riding');
    const can = (role: string) => page.evaluate(`S.staffRole='${role}';[_bdgCanGive(_bdgById('bd_first_lap')),_bdgCanGive(_bdgById('bd_marshal'))]`);
    expect(await can('frontdesk')).toEqual([true, true]);
    expect(await can('admin')).toEqual([true, true]);
  });

  test('Squad Captain and Fuel Stop are given by hand like any other (the owner, 2026-10-12: "any badge for whoever they want")', async ({ page }) => {
    const paid = [
      { id: 'bd_squad', slug: 'squad', icon: 'people', color: 'blue', name: 'Squad Captain', system: true, auto: true, retired: false, sort: 160 },
      { id: 'bd_fuel', slug: 'fuel', icon: 'bottle', color: 'red', name: 'Fuel Stop', system: true, auto: true, retired: false, sort: 170 },
    ];
    const c4 = { id: 'c4', name: 'Nora Fahad', email: 'nora.fahad@gmail.com', phone: '+966551876218', gender: 'female', created_at: '2026-06-13T09:00:00Z' };
    await staff(page, { badges: [...badges, ...paid], customers: [...customers, c4] });
    await community(page, 'badges');
    expect(await page.evaluate(`[_bdgCanGive(_bdgById('bd_squad')),_bdgCanGive(_bdgById('bd_fuel')),_bdgCanGive(_bdgById('bd_first_lap'))]`)).toEqual([true, true, true]);
    await expect(page.locator('.bdg-row[data-badge="bd_squad"]').getByRole('button', { name: 'Give to a rider' })).toHaveCount(1);
    // The rider's dialog offers them with First Lap.
    await page.evaluate(`_bdgOpen('c4')`);
    const picks = page.locator('.bdg-dlg .bdg-pick');
    await expect(picks.filter({ hasText: 'First Lap' })).toHaveCount(1);
    await expect(picks.filter({ hasText: /Squad Captain|Fuel Stop/ })).toHaveCount(2);
  });

  test('an admin gives any badge to any rider, an earned one included (the owner, 2026-10-02)', async ({ page }) => {
    const c4 = { id: 'c4', name: 'Nora Fahad', email: 'nora.fahad@gmail.com', phone: '+966551876218', gender: 'female', created_at: '2026-06-13T09:00:00Z' };
    await staff(page, { customers: [...customers, c4] });
    // In a rider's dialog the admin is offered it, for one who has not earned it.
    await page.evaluate(`_bdgOpen('c4')`);
    await expect(modal(page).locator('.bdg-pick', { hasText: 'First Lap' })).toHaveCount(1);
    await page.evaluate(`_bdgDlgClose()`);
    await community(page, 'badges');
    const sent = writes(page, 'customer_badges');
    const fl = page.locator('.bdg-row[data-badge="bd_first_lap"]');
    await expect(fl.getByRole('button', { name: 'Give to a ride', exact: true })).toHaveCount(1);
    await fl.getByRole('button', { name: 'Give to a rider' }).click();
    await fl.getByLabel('Find a rider').fill('nora');
    await fl.locator('#bdg-rider-res .bdg-hold[data-cust="c4"]').getByRole('button', { name: 'Give badge' }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].postDataJSON()).toMatchObject([{ customer_id: 'c4', badge_id: 'bd_first_lap' }]);
    // Lina earned it by riding: she reads Has it.
    await fl.getByLabel('Find a rider').fill('lina');
    await expect(fl.locator('#bdg-rider-res')).toContainText('Has it');
  });

  test('a database without the badges tables: no Badges button, and the tab says why', async ({ page }) => {
    await staff(page, { badges: [], customer_badges: [] });
    await community(page, 'accounts');
    await expect(page.locator('#am-cust-rows .am-row[data-cust="c1"]')).toBeVisible();
    expect(await page.evaluate(`S._rowMenus['am:c1'].some(i=>/Badges/.test(i.label))`)).toBe(false);
    await page.evaluate(`setStaffTab('community');setCommTab('badges')`);
    await expect(page.locator('#tab-community')).toContainText('Badges are not set up on the database yet.');
  });
});

test.describe('@customer:account badges', () => {
  const mine = [
    { slug: 'bd_cnight', icon: 'moon', color: 'purple', name: 'Night Owl', name_ar: 'بومة الليل', description: 'Rode a late ride', system: false, note: null, at: '2026-09-01T10:00:00Z' },
    { slug: 'marshal', icon: 'shield', color: 'orange', name: 'Marshal', system: true, note: 'Thanks for sweeping', at: new Date(Date.now() - 36e5).toISOString() },
  ];
  async function rider(page: Page, fx: Fixtures) {
    await stubSupabase(page, { sessions, queue_entries: [rated(row('q1', P1, 2, 'Spec Rider', 'c1', 'done', true))], ...fx });
    await loginCustomer(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('account','badges')`); // the badges are the account's Badges part (2026-11-09)
  }

  test('the rider\'s search finds a badge by its name, how it is earned or a level, earned or not, and keeps the caret', async ({ page }) => {
    await rider(page, { 'rpc:customer_my_badges': mine });
    await page.locator('#badge-pop').getByRole('button', { name: 'Close' }).click();
    const q = page.locator('#mr-bdg-q'), tiles = page.locator('#tab-account .mr-badges .mr-badge'), more = page.locator('#mr-badges-more');
    await expect(tiles).toHaveCount(3);
    await q.fill('late ride'); // how it is earned
    await expect(tiles).toHaveCount(1);
    await expect(tiles).toContainText('Night Owl');
    await expect(more).toHaveCount(0);
    await q.fill('race director'); // a level of the Marshal ladder
    await expect(tiles).toHaveCount(1);
    await expect(tiles).toContainText('Marshal');
    await tiles.click(); // it opens its own badge
    await expect(page.locator('#badge-pop')).toContainText('Race Director');
    await page.locator('#badge-pop').getByRole('button', { name: 'Close' }).click();
    await q.fill('champion'); // one still to earn
    await expect(tiles.filter({ hasText: 'Champion' })).toHaveClass(/locked/);
    await q.focus();
    await page.evaluate('_mrBadgesPaint()'); // a list that comes in late repaints the page
    await expect(q).toBeFocused();
    await expect(q).toHaveValue('champion');
    await q.fill('zzqqxx');
    await expect(tiles).toHaveCount(0);
    await expect(page.locator('.mr-bdg-none')).toHaveText('No badge matches.');
    await q.fill('');
    await expect(tiles).toHaveCount(3);
    await expect(more).toBeVisible();
  });

  test('the badges staff gave come first among the earned, drawn, and the newest pops up once', async ({ page }) => {
    await rider(page, { 'rpc:customer_my_badges': mine });
    const pop = page.locator('#badge-pop');
    await expect(pop).toContainText('New badge!');
    await expect(pop).toContainText('Marshal');
    await expect(pop).toContainText('Thanks for sweeping');
    await expect(pop).toContainText('Given by the MicroMobility team');
    await expect(pop.locator('svg.bdg-m.bdc-orange')).toHaveCount(2); // its medal, and level 1 of the Marshal ladder (2026-10-12)
    await expect(pop.locator('.badge-lvl')).toHaveText([/Marshal/, /Senior Marshal[\s\S]*10 rides/, /Chief Marshal[\s\S]*25 rides/, /Clerk of the Course[\s\S]*50 rides/, /Race Director[\s\S]*100 rides/]);
    await pop.getByRole('button', { name: 'Close' }).click();

    const chips = page.locator('#tab-account .mr-badges .mr-badge');
    const more = page.locator('#tab-account #mr-badges-more');
    // Only the earned take room (2026-09-30): the two given and First Lap. The twelve to earn by
    // riding (National Day 96 and Back on Track wait until earned; each ladder is one badge since
    // 2026-10-09) and the eight other ones staff give (the T100's triathlons, its run and Bike Owner ladders among them)
    // fold under Badges to earn, which says how many and shows four of them greyed.
    await expect(chips).toHaveCount(3);
    await expect(page.locator('#tab-account .mr-badges-n')).toHaveText('3/25');
    await expect(chips.nth(0)).toContainText('Night Owl');
    await expect(chips.nth(1)).toContainText('Marshal');
    await expect(chips.nth(2)).toContainText('First Lap');
    await expect(chips.nth(2)).not.toHaveClass(/locked/); // a done, paid ride
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(more).toContainText('Badges to earn');
    await expect(more).toContainText('Show');
    await expect(more.locator('.mr-bm-n')).toHaveText('22');
    await expect(more.locator('.mr-bm-peek svg.bdg-m')).toHaveCount(4);
    // Open: every badge, in the same order as before, the button kept in focus and reading Hide.
    await more.click();
    await expect(chips).toHaveCount(25);
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(more).toContainText('Hide');
    await expect(more).toBeFocused();
    await expect(more.locator('.mr-bm-peek')).toHaveCount(0);
    await expect(chips.nth(3)).toContainText('Race Ready');
    await expect(chips.nth(3)).toHaveClass(/locked/); // name, email and phone only: a third of the profile
    await expect(chips.nth(3)).toContainText('33%');
    await expect(chips.nth(20)).toContainText('Race Spirit');
    await expect(chips.nth(20)).toHaveClass(/locked/);
    await expect(chips.nth(21)).toContainText('T100 Sprint Finisher'); // the race ladder, at its first level
    await expect(chips.nth(22)).toContainText('T100 Run Finisher');
    await expect(page.locator('#tab-account .mr-badges svg.bdg-m')).toHaveCount(25);
    expect(EMOJI.test(await page.locator('#mr-badges-host').innerText())).toBe(false);

    // Seen on this device: asked again, it does not pop up a second time.
    await page.evaluate(`S._bdgMine.at=0;renderAccount()`);
    await page.waitForFunction('S._bdgMine&&!S._bdgMine.busy');
    await page.waitForTimeout(200);
    await expect(pop).toHaveCount(0);
    // It stays open through that repaint, and closes again.
    await expect(chips).toHaveCount(25);
    await more.click();
    await expect(chips).toHaveCount(3);
    await expect(more).toHaveAttribute('aria-expanded', 'false');

    // A badge an admin made reads its Arabic name in Arabic, its English one elsewhere.
    expect(await page.evaluate(`(()=>{const b=S._bdgMine.list[0],en=_bdgName(b);S.lang='ar';const ar=_bdgName(b);S.lang='en';return[en,ar];})()`)).toEqual(['Night Owl', 'بومة الليل']);
  });

  // The user, 2026-11-09: "when entering my account as a customer why is it showing me getting badges i already have
  // from before". This device has never shown them (a new phone, another browser, storage Safari wiped): still no pop-up.
  test('badges held from before never pop up as new on a device that never showed them', async ({ page }) => {
    const old = [mine[0], { ...mine[1], at: new Date(Date.now() - 10 * 864e5).toISOString() }];
    await rider(page, { 'rpc:customer_my_badges': old });
    await page.waitForFunction('S._bdgMine&&!S._bdgMine.busy&&S._bdgMine.list.length===2');
    await page.evaluate(`renderAccount()`);
    await page.waitForTimeout(300);
    await expect(page.locator('#badge-pop')).toHaveCount(0);
    await expect(page.locator('#tab-account .mr-badges .mr-badge.given')).toHaveCount(2); // held all the same
    expect(await page.evaluate(`[_bdgFresh(new Date(Date.now()-2*864e5).toISOString()),_bdgFresh(new Date(Date.now()-4*864e5).toISOString()),_bdgFresh(''),_bdgFresh('2099-01-01')]`)).toEqual([true, false, false, true]);
  });

  test('a Recruiter level pops up when more friends ride than this device last counted, never for the first count it sees', async ({ page }) => {
    await rider(page, { 'rpc:customer_referral': { ok: true, on: true, code: 'K7MQ2X', days: 60, cap: 10, joined: 3, rode: 1, earned: 1, referred: false, can_enter: false, rewards: [] } });
    await expect.poll(() => page.evaluate('S._refMine&&S._refMine.rode')).toBe(1);
    const pop = page.locator('#badge-pop');
    await page.evaluate(`renderAccount()`);
    await expect.poll(() => page.evaluate(`localStorage.getItem('cq_bdg_recn_c1')`)).toBe('1');
    await expect(pop).toHaveCount(0);
    await page.evaluate(`S._refMine={...S._refMine,rode:3};renderAccount()`);
    await expect(pop).toContainText('New badge!');
    expect(await page.evaluate(`localStorage.getItem('cq_bdg_recn_c1')`)).toBe('3');
    await pop.getByRole('button', { name: 'Close' }).click();
    await page.evaluate(`renderAccount()`);
    await page.waitForTimeout(300);
    await expect(pop).toHaveCount(0);
  });

  test('the T100 race badges: given by staff, one medal per race it has, the 100km, the Sprint and the runs (2026-10-08, 2026-12-30)', async ({ page }) => {
    const t100 = [{ slug: 't100', icon: 't100', color: 'gold', name: 'T100 Finisher', system: true, note: 'Jeddah', at: new Date(Date.now() - 36e5).toISOString() }];
    await rider(page, { 'rpc:customer_my_badges': t100 });
    const pop = page.locator('#badge-pop');
    const tile = page.locator('#tab-account .mr-badges .mr-badge.ladder', { hasText: 'T100 Finisher' });
    await expect(tile).toBeVisible();
    await expect(pop).toHaveCount(0); // a race's medal is shown by the race pop-up, not by Account (2026-12-25)
    await tile.click();
    await expect(pop).toContainText('T100 Finisher');
    await expect(pop).toContainText('Finished the 100km Triathlon at the Saudi Arabia T100 in Jeddah'); // its words name the race and the event since 2026-12-09
    await expect(pop.locator('svg.badge-pop-ic.bdg-race')).toHaveCount(1);
    await expect(pop.locator('svg.badge-pop-ic image.bdg-t1l')).toHaveCount(1); // the T100 medal carries T100's own logo (2026-12-09)
    // One badge in two levels: T100 brings the Sprint with it, each its own medal. The run is not one of them.
    await expect(pop.locator('.badge-pop-lvn')).toHaveText('Level 2 of 2');
    await expect(pop.locator('.badge-lvl.on')).toHaveCount(2);
    await expect(pop.locator('.badge-lvl svg.bdg-race text:first-of-type')).toHaveText(['SPRINT']);
    await expect(pop.locator('.badge-lvl svg.bdg-race image.bdg-t1l')).toHaveCount(2);
    await pop.getByRole('button', { name: 'Close' }).click();
    await expect(tile).not.toHaveClass(/locked/);
    await expect(tile.locator('.mr-badge-lv i.on')).toHaveCount(2);
    await expect(page.locator('#tab-account .mr-badge', { hasText: 'T100 Sprint Finisher' })).toHaveCount(0);
    expect(await page.evaluate(`['t100','t100_sprint','t100_run'].map(k=>BD_SYS[k][0]===k&&!!BDG_T1[k]&&!BDG_GLYPH[k]&&BDG_GIVEN_SYS.includes(k)&&_rslMedal(k))`)).toEqual([true, true, true]);
    expect(await page.evaluate(`[BD_SYS.t50,BD_SYS.t25,BDG_LADDER_OF.get('t100_run')].map(x=>x===undefined)`)).toEqual([true, true, true]); // no such race; the run is no level of a triathlon
    expect(await page.evaluate(`[_bdgMedal('t100_run','silver').includes('>RUN</text>'),_bdgMedal('t100_sprint','blue').includes('>SPRINT</text>')]`)).toEqual([true, true]);
    const ar = JSON.parse(readFileSync('lang/ar.json', 'utf8'));
    expect([ar.bdgT100, ar.bdgT100Run]).toEqual(['إنجاز T100', 'إنجاز جري T100']);
  });

  // Ironman 70.3 and 140.6 (the user, 2026-11-13: "add a new half iron man and full iron man badges", then "ironman 70.3
  // ironman 140.6"): staff-given, the T100 medal on a red ribbon, one badge in two levels.
  const imCat = [
    { slug: 'ironman_1406', icon: 'ironman_1406', color: 'gold', name: 'Ironman 140.6 Finisher', system: true, auto: false, sort: 88, held_only: false },
    { slug: 'ironman_703', icon: 'ironman_703', color: 'silver', name: 'Ironman 70.3 Finisher', system: true, auto: false, sort: 89, held_only: false },
    { slug: 'first_lap', icon: 'flag', color: 'green', name: 'First Lap', system: true, auto: true, sort: 100 },
  ];

  test('the Ironman badges: every rider sees 70.3 greyed first, to ask for, as one badge in two levels', async ({ page }) => {
    await rider(page, { 'rpc:customer_my_badges': [], 'rpc:badge_catalog': imCat });
    await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0&&S._bdgMine&&!S._bdgMine.busy');
    await page.locator('#mr-badges-more').click();
    await expect.poll(() => scoutNames(page)).toEqual(['First Lap', 'Ironman 70.3 Finisher']);
    const tile = page.locator('#tab-account .mr-badge.ladder', { hasText: 'Ironman 70.3 Finisher' });
    await expect(tile).toHaveClass(/locked/);
    await expect(tile.locator('svg.bdg-race text').first()).toHaveText('70.3');
    await expect(tile.locator('.mr-badge-lv i')).toHaveCount(2);
    expect(await page.evaluate(`_bdrChoices(_mrBadgeList(S.loggedIn)).map(x=>x.b.slug).sort()`)).toEqual(['ironman_1406', 'ironman_703']);
  });

  test('the Ironman badges: 140.6 given pops up with 70.3 under it, both medals on the red ribbon, in every language', async ({ page }) => {
    const held = { slug: 'ironman_1406', icon: 'ironman_1406', color: 'gold', name: 'Ironman 140.6 Finisher', system: true, note: 'Ironman Barcelona', at: new Date(Date.now() - 36e5).toISOString() };
    await rider(page, { 'rpc:customer_my_badges': [held], 'rpc:badge_catalog': imCat });
    const pop = page.locator('#badge-pop');
    await expect(pop).toContainText('Ironman 140.6 Finisher');
    await expect(pop).toContainText('Finished a full Ironman 140.6 triathlon');
    await expect(pop.locator('.badge-pop-about')).toContainText('a 3.8 km swim, 180 km on the bike and a 42.2 km run');
    await expect(pop.locator('svg.badge-pop-ic.bdg-race text').first()).toHaveText('140.6');
    await expect(pop.locator('svg.badge-pop-ic.bdg-race path').first()).toHaveAttribute('fill', '#c8202f');
    // the IRONMAN M-Dot over the race's total distance (the user, 2026-11-13: "change the design to include the ironman logos
    // with the total distance of the race besides it or under it"); the T100 medals keep the name alone
    await expect(pop.locator('svg.badge-pop-ic.bdg-race path[fill="#e31837"]')).toHaveCount(1);
    expect(await page.evaluate(`['ironman_703','ironman_1406','t100'].map(k=>{const s=_bdgMedal(k,'gold'),i=s.indexOf('#e31837');return [s.includes('fill="#e31837" d="'+BDG_MDOT),i>0&&i<s.indexOf('>'+BDG_RACE[k][0]+'</text>')];})`))
      .toEqual([[true, true], [true, true], [false, false]]);
    await expect(pop.locator('.badge-pop-lvn')).toHaveText('Level 2 of 2');
    await expect(pop.locator('.badge-lvl.on')).toHaveCount(2);
    await expect(pop.locator('.badge-lvl svg.bdg-race text:first-of-type')).toHaveText(['70.3', '140.6']);
    await pop.getByRole('button', { name: 'Close' }).click();
    const tile = page.locator('#tab-account .mr-badges .mr-badge.ladder', { hasText: 'Ironman 140.6 Finisher' });
    await expect(tile).not.toHaveClass(/locked/);
    await expect(tile.locator('.mr-badge-lv i.on')).toHaveCount(2);
    await expect(page.locator('#tab-account .mr-badge', { hasText: 'Ironman 70.3 Finisher' })).toHaveCount(0);
    // the T100 medals keep their own drawing (T100's navy and aqua since 2026-12-09); neither Ironman drawing is offered in the icon picker
    expect(await page.evaluate(`[_bdgMedal('t100','gold').includes('bdg-t1')&&!_bdgMedal('t100','gold').includes('#c8202f'),...['ironman_703','ironman_1406'].map(k=>BD_SYS[k][0]===k&&!!BDG_RACE[k]&&!BDG_GLYPH[k])]`)).toEqual([true, true, true]);
    const langs = ['ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms'].map((l) => JSON.parse(readFileSync(`lang/${l}.json`, 'utf8')));
    expect(langs[0].bdgIronman703).toBe('إنجاز آيرونمان 70.3');
    for (const L of langs) for (const k of ['bdgIronman703', 'bdgIronman703D', 'bdgIronman703A', 'bdgIronman1406', 'bdgIronman1406D', 'bdgIronman1406A']) expect(L[k], k).toBeTruthy();
  });

  test('a ladder is one tile at its level reached, with the next level as the closest badge (the owner, 2026-10-09)', async ({ page }) => {
    // A week apart, but never the Defe ride's day (its Rode with Defe pop-up came first, red on 2026-10-31 only): that
    // ride moves a day earlier, the Friday of the same Sunday-to-Saturday week (_bdgWk).
    const wk = (n: number) => (day(-n * 7) === '2026-10-24' ? day(-n * 7 - 1) : day(-n * 7));
    const ss = [1, 2, 3, 4, 5].map((n) => ({ ...sessions[0], id: wk(n), session_date: wk(n), created_at: n }));
    await stubSupabase(page, { sessions: ss, queue_entries: ss.map((x, i) => rated(row('r' + i, x.id, 2, 'Spec Rider', 'c1', 'done', true))) });
    await loginCustomer(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('account','badges')`); // the badges are the account's Badges part (2026-11-09)
    // Five rides: First Lap and Grid Regular, one tile showing Grid Regular, two of four marks filled.
    const tile = page.locator('#tab-account .mr-badges .mr-badge.ladder', { hasText: 'Grid Regular' });
    await expect(tile).not.toHaveClass(/locked/);
    await expect(tile.locator('.mr-badge-lv i')).toHaveCount(4);
    await expect(tile.locator('.mr-badge-lv i.on')).toHaveCount(2);
    await expect(page.locator('#tab-account .mr-badge', { hasText: /^First Lap$/ })).toHaveCount(0);
    // Five weeks running earned Hot Streak, so its next level, Safety Car (5/6), is the closest badge.
    await expect(page.locator('#tab-account .mr-badge.ladder', { hasText: 'Hot Streak' })).not.toHaveClass(/locked/);
    await expect(page.locator('#tab-account .bd-next-row').first()).toContainText('Safety Car');
    await expect(page.locator('#tab-account .bd-next-row').first()).toContainText('5/6');
    await tile.click();
    const pop = page.locator('#badge-pop');
    await expect(pop.locator('.badge-pop-lvn')).toHaveText('Level 2 of 4');
    await expect(pop.locator('.badge-lvl.on')).toHaveCount(2);
    await expect(pop.locator('.badge-lvl.cur')).toContainText('Grid Regular');
    await expect(pop.locator('.badge-lvl').nth(2)).toContainText('5/10');
    expect(EMOJI.test(await pop.innerText())).toBe(false);
  });

  test('a database without customer_my_badges still shows the ride badges', async ({ page }) => {
    await rider(page, { 'rpc:customer_my_badges': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.customer_my_badges' } } });
    await page.waitForFunction('S._bdgMine&&!S._bdgMine.busy');
    await expect(page.locator('#tab-account .mr-badges .mr-badge')).toHaveCount(1); // First Lap
    await expect(page.locator('#mr-badges-more .mr-bm-n')).toHaveText('23'); // the other thirteen ride badges (the Friday Ride ladder since 2026-12-30, the distance ladder since 2026-10-16) and the ten staff give (no Super Licence since 2026-12-30: holders only; the T100 Run since 2026-12-30, Bike Owner since 2026-10-12, Volunteer since 2026-11-05), a ladder one each
    await expect(page.locator('#badge-pop')).toHaveCount(0);
    await page.locator('#tab-account .mr-badge', { hasText: 'First Lap' }).click();
    await expect(page.locator('#badge-pop')).toContainText('First Lap');
    await expect(page.locator('#badge-pop .badge-pop-about')).toContainText('Every rider\'s story starts with one lap');
    await expect(page.locator('#badge-pop .badge-pop-lvn')).toHaveText('Level 1 of 4');
    await expect(page.locator('#badge-pop .badge-lvl').first().locator('.badge-lvl-n svg')).toHaveCount(1);
    await expect(page.locator('#badge-pop .badge-lvl')).toHaveText([/First Lap/, /Grid Regular[\s\S]*1\/5/, /Podium Pace[\s\S]*1\/10/, /Corniche 25[\s\S]*1\/25/]);
  });

  test('the whole catalogue in order, in equal tiles: a retired badge only for a rider who holds it, an admin\'s own greyed until given', async ({ page }) => {
    const sys = (slug: string, sort: number, auto = true) => ({ slug, icon: 'flag', color: 'green', name: slug, system: true, auto, sort });
    const catalog = [
      ...['marshal', 'pit_crew', 'green_flag', 'super_licence', 'scrutineer', 'champion', 'spirit'].map((x, i) => sys(x, 10 + i * 10, false)),
      ...['national_day_96', 'complete_profile', 'first_lap', 'regular', 'podium', 'front_row', 'carbon', 'streak', 'squad', 'corniche25', 'back_on_track', 'safety_car',
        'endurance', 'triple_crown', 'rolling_start', 'slipstream', 'paceline', 'peloton', 'grand_tour', 'hall_of_fame', 'clean_sheet', 'works_team', 'winter_series', 'ramadan_nights', 'founding_day'].map((x, i) => sys(x, 90 + i * 10)),
      // 'fuel' is not here: retired. Night Owl is an admin's own, not given to this rider.
      { slug: 'bd_cnight', icon: 'moon', color: 'purple', name: 'Night Owl', description: 'Rode a late ride', system: false, auto: false, sort: 500 },
    ];
    // A season that is never open today (a fixed 1 Dec - 28 Feb window failed on 1 Dec 2026): the month six months from now.
    const om = String(((new Date().getMonth() + 6) % 12) + 1).padStart(2, '0'), OFF_SEASON = { from: `${om}-01`, to: `${om}-28` };
    // Out of sight until a week before its season starts (the user, 2026-12-30): one six months off, one 9 days off, one 6 days off.
    const d = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
    await rider(page, {
      'rpc:customer_my_badges': [mine[1]],
      'rpc:badge_catalog': catalog,
      'rpc:badge_seasons': [
        { slug: 'winter_series', icon: 'snow', color: 'blue', name: 'Winter Series', system: true, rule: { rides: 6, windows: [OFF_SEASON] } },
        { slug: 'ramadan_nights', icon: 'lantern', color: 'purple', name: 'Ramadan Nights', system: true, rule: { rides: 3, windows: [{ from: d(-60), to: d(-30) }, { from: d(9), to: d(30) }] } },
        { slug: 'founding_day', icon: 'fort', color: 'orange', name: 'Founding Day', system: true, rule: { rides: 1, windows: [{ from: d(6), to: d(16) }] } },
      ],
    });
    await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0');
    // The new Marshal pops up first; closed, Badges to earn opens the rest.
    await page.locator('#badge-pop').getByRole('button', { name: 'Close' }).click();
    await page.locator('#mr-badges-more').click();
    const chips = page.locator('#tab-account .mr-badges .mr-badge');
    const names = () => chips.evaluateAll((els) => els.map((e) => e.querySelector('.mr-badge-nm')!.textContent));
    await expect.poll(names).toEqual([
      'Marshal', 'First Lap', // earned: the given one, then by riding (First Lap the ladder to Corniche 25)
      'Race Ready', 'Front Row', 'Carbon Club', 'Hot Streak', 'Squad Captain', 'Triple Crown', 'Clean Sheet', 'Rolling Start', 'Works Team', // to earn by riding (no Fuel Stop: retired); Hot Streak and Rolling Start are ladders
      'Founding Day', // dated, a week or less from its start; Winter Series and Ramadan Nights wait for theirs
      'Pit Crew', 'Green Flag', 'Scrutineer', // staff give them (no Super Licence: only its holders see it, 2026-12-30)
      'Champion', 'Race Spirit', 'Night Owl',
    ]);
    await expect(page.locator('#tab-account .mr-badges-n')).toHaveText('2/18');
    // Every tile the same size, the earned and the ones to earn alike.
    const sizes = await chips.evaluateAll((els) => [...new Set(els.map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.width) + 'x' + Math.round(r.height); }))]);
    expect(sizes).toHaveLength(1);
    // Not open yet, its popup says when it opens.
    await chips.filter({ hasText: 'Founding Day' }).click();
    await expect(page.locator('#badge-pop')).toContainText('Opens');
  });

  // Talent Scout (the user, 2026-11-12: "a new badge for helping hire a micromobilian make only visible for its holders";
  // "its for helping someone from the community get hired outside of micromobilty, or helped him get a job").
  const scoutCat = [
    { slug: 'marshal', icon: 'shield', color: 'orange', name: 'Marshal', system: true, auto: false, sort: 10 },
    { slug: 'talent_scout', icon: 'pass', color: 'gold', name: 'Talent Scout', system: true, auto: false, sort: 86 },
    { slug: 'first_lap', icon: 'flag', color: 'green', name: 'First Lap', system: true, auto: true, sort: 100 },
  ];
  const scoutNames = (page: Page) => page.locator('#tab-account .mr-badges .mr-badge').evaluateAll((els) => els.map((e) => e.querySelector('.mr-badge-nm')!.textContent));

  test('Talent Scout is out of sight for a rider who does not hold it: not under Badges to earn, never offered to request', async ({ page }) => {
    await rider(page, { 'rpc:customer_my_badges': [], 'rpc:badge_catalog': scoutCat });
    await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0&&S._bdgMine&&!S._bdgMine.busy');
    await page.locator('#mr-badges-more').click();
    await expect.poll(() => scoutNames(page)).toEqual(['First Lap', 'Marshal']); // Marshal, given by staff too, still shows greyed
    await expect(page.locator('#tab-account .mr-badges-n')).toHaveText('1/2');
    await expect(page.locator('#tab-account')).not.toContainText('Talent Scout');
    expect(await page.evaluate(`_bdrChoices(_mrBadgeList(S.loggedIn)).map(x=>x.b.slug)`)).toEqual(['marshal']);
  });

  test('Talent Scout shows to its holder as an earned badge: the team pass on the gold medal, and what it is for', async ({ page }) => {
    const held = { slug: 'talent_scout', icon: 'pass', color: 'gold', name: 'Talent Scout', system: true, note: null, at: '2026-09-01T10:00:00Z' };
    await rider(page, { 'rpc:customer_my_badges': [held], 'rpc:badge_catalog': scoutCat });
    await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0&&S._bdgMine&&!S._bdgMine.busy');
    await expect.poll(() => scoutNames(page)).toEqual(['Talent Scout', 'First Lap']); // the given one first among the earned
    await expect(page.locator('#tab-account .mr-badges-n')).toHaveText('2/3');
    const chip = page.locator('#tab-account .mr-badge', { hasText: 'Talent Scout' });
    await expect(chip).not.toHaveClass(/locked/);
    await expect(chip.locator('svg.bdg-m.bdc-gold')).toHaveCount(1);
    expect(await page.evaluate(`BDG_GLYPH.pass===undefined`)).toBe(false);
    await chip.click();
    await expect(page.locator('#badge-pop .badge-pop-about')).toContainText('someone from the MicroMobility community get hired or find a job');
    expect(await page.evaluate(`_bdrChoices(_mrBadgeList(S.loggedIn)).map(x=>x.b.slug)`)).toEqual(['marshal']);
  });

  // Super Licence, Learn to ride's badge (the user, 2026-12-30: "hide the learn to ride badge too only for its earners show it"),
  // and Rode the ALVAS TT Bike, the level over Carbon Club (the same day; migration 20261231110000).
  const ttCat = [
    { slug: 'super_licence', icon: 'card', color: 'purple', name: 'Super Licence', system: true, auto: false, sort: 40, held_only: true },
    { slug: 'first_lap', icon: 'flag', color: 'green', name: 'First Lap', system: true, auto: true, sort: 100 },
    { slug: 'carbon', icon: 'bike', color: 'silver', name: 'Carbon Club', system: true, auto: true, sort: 140 },
    { slug: 'alvas_tt', icon: 'alvas_tt', color: 'purple', name: 'Rode the ALVAS TT Bike', system: true, auto: false, sort: 141, held_only: false },
  ];

  test('Super Licence is out of sight until held; the ALVAS TT is the level to reach over Carbon Club, and can be asked for', async ({ page }) => {
    await rider(page, { 'rpc:customer_my_badges': [], 'rpc:badge_catalog': ttCat });
    await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0&&S._bdgMine&&!S._bdgMine.busy');
    await page.locator('#mr-badges-more').click();
    await expect.poll(() => scoutNames(page)).toContain('Carbon Club');
    expect(await scoutNames(page)).not.toContain('Super Licence');
    expect(await scoutNames(page)).not.toContain('Rode the ALVAS TT Bike'); // a level, not a tile of its own
    expect(await page.evaluate(`_bdrChoices(_mrBadgeList(S.loggedIn)).map(x=>x.b.slug)`)).toEqual(['carbon', 'alvas_tt']);
    await page.locator('#tab-account .mr-badge', { hasText: 'Carbon Club' }).click();
    await expect(page.locator('#badge-pop .badge-lvl')).toHaveText([/Carbon Club/, /Rode the ALVAS TT Bike/]);
  });

  test('held, Super Licence shows and the ALVAS TT brings Carbon Club, the bike drawn on its medal, named in every language', async ({ page }) => {
    const held = [ttCat[0], ttCat[3]].map((b) => ({ ...b, note: null, at: '2026-09-01T10:00:00Z' }));
    await rider(page, { 'rpc:customer_my_badges': held, 'rpc:badge_catalog': ttCat });
    await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0&&S._bdgMine&&!S._bdgMine.busy');
    await expect.poll(async () => (await scoutNames(page)).sort()).toEqual(['First Lap', 'Rode the ALVAS TT Bike', 'Super Licence']);
    const chip = page.locator('#tab-account .mr-badge', { hasText: 'ALVAS TT' });
    await expect(chip.locator('svg.bdg-m.bdg-tt')).toHaveCount(1);
    const svg = await page.evaluate(`_bdgMedal('alvas_tt','purple')`) as string;
    expect(svg).not.toContain('<text'); // no words on the medal (the user, 2027-01-01: "remove the text from the design")
    expect(svg).toContain('cy="22.6"'); // the bike in the middle of the medal
    expect(svg).not.toContain('<g'); // .bdg-m g would paint it one colour
    await chip.click();
    await expect(page.locator('#badge-pop .badge-pop-lvn')).toHaveText('Level 2 of 2');
    await expect(page.locator('#badge-pop .badge-lvl.on')).toHaveCount(2);
    await expect(page.locator('#badge-pop .badge-pop-about')).toContainText('time-trial bike');
    for (const l of ['fr', 'es', 'pt', 'de', 'id', 'ms', 'tl', 'ru', 'zh', 'ja', 'hi', 'ne', 'bn', 'ur']) {
      const j = JSON.parse(readFileSync(`i18n/${l}.json`, 'utf8'));
      for (const k of ['bdgAlvasTt', 'bdgAlvasTtD', 'bdgAlvasTtA']) expect(j[k], `${l} ${k}`).toContain('ALVAS TT');
    }
  });

  // Drove the MicroVan (the user, 2026-12-30: "add a new badge called Drove the MicroVan for driving the micromobility van ...
  // i want the badge to have the van in it"; migration 20261230160000): staff-given, held only, the van drawn on its medal.
  const vanCat = [
    { slug: 'marshal', icon: 'shield', color: 'orange', name: 'Marshal', system: true, auto: false, sort: 10 },
    { slug: 'microvan', icon: 'microvan', color: 'green', name: 'Drove the MicroVan', system: true, auto: false, sort: 88, held_only: true },
    { slug: 'first_lap', icon: 'flag', color: 'green', name: 'First Lap', system: true, auto: true, sort: 100 },
  ];

  test('Drove the MicroVan is out of sight for a rider who does not hold it, and never offered to request', async ({ page }) => {
    await rider(page, { 'rpc:customer_my_badges': [], 'rpc:badge_catalog': vanCat });
    await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0&&S._bdgMine&&!S._bdgMine.busy');
    await page.locator('#mr-badges-more').click();
    await expect.poll(() => scoutNames(page)).toEqual(['First Lap', 'Marshal']);
    await expect(page.locator('#tab-account')).not.toContainText('MicroVan');
    expect(await page.evaluate(`_bdrChoices(_mrBadgeList(S.loggedIn)).map(x=>x.b.slug)`)).toEqual(['marshal']);
    expect(await page.evaluate(`[BD_SYS.microvan,BDG_HELD_ONLY.has('microvan')]`)).toEqual([['microvan', 'green', 'bdgMicroVan'], true]);
  });

  test('Drove the MicroVan shows to its holder with the van drawn on the medal, and is named in every language', async ({ page }) => {
    const held = { slug: 'microvan', icon: 'microvan', color: 'green', name: 'Drove the MicroVan', system: true, note: null, at: '2026-09-01T10:00:00Z' };
    await rider(page, { 'rpc:customer_my_badges': [held], 'rpc:badge_catalog': vanCat });
    await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0&&S._bdgMine&&!S._bdgMine.busy');
    await expect.poll(() => scoutNames(page)).toEqual(['Drove the MicroVan', 'First Lap']);
    const chip = page.locator('#tab-account .mr-badge', { hasText: 'Drove the MicroVan' });
    await expect(chip).not.toHaveClass(/locked/);
    await expect(chip.locator('svg.bdg-m.bdg-van')).toHaveCount(1);
    // the van as it is: black body, the green M and stripe, the lettering, two wheels; no <g> (.bdg-m g would paint it one colour)
    const svg = await page.evaluate(`_bdgMedal('microvan','green')`) as string;
    expect(svg).toContain('fill="#161616"');
    expect(svg).toContain('stroke="#19f08f"');
    expect(svg).toMatch(/>micro<\/text>.*>mobility<\/text>.*>MICROVAN<\/text>/);
    expect(svg.match(/r="2\.7"/g)).toHaveLength(2);
    expect(svg).not.toContain('<g');
    // two drawings on one page keep a gradient each
    const ids = await page.evaluate(`[_bdgMedal('microvan','green'),_bdgMedal('microvan','green')].map(s=>(s.match(/linearGradient id="([^"]+)"/)||[])[1])`) as string[];
    expect(ids[0]).not.toBe(ids[1]);
    await chip.click();
    await expect(page.locator('#badge-pop .badge-pop-about')).toContainText('taking the wheel of the MicroVan');
    await expect(page.locator('#badge-pop svg.bdg-van')).toHaveCount(1);
    for (const l of ['fr', 'es', 'pt', 'de', 'id', 'ms', 'tl', 'ru', 'zh', 'ja', 'hi', 'ne', 'bn', 'ur']) {
      const j = JSON.parse(readFileSync(`i18n/${l}.json`, 'utf8'));
      for (const k of ['bdgMicroVan', 'bdgMicroVanD', 'bdgMicroVanA']) expect(j[k], `${l} ${k}`).toContain('MicroVan');
    }
  });

  // Swimming Instructor and each badge's "Customers and members see it" switch (the user, 2026-11-12: "create a swimming
  // instructor badge to only be [visible] to it's holders, add a switch to all badges that has to do with the visibility
  // of the badges to customers and members"): badge_catalog's held_only decides, the app's own list where it has none.
  const visCat = (swim: boolean, extra: Record<string, unknown> = {}) => [
    { slug: 'marshal', icon: 'shield', color: 'orange', name: 'Marshal', system: true, auto: false, sort: 10, ...('marshal' in extra ? { held_only: extra.marshal } : {}) },
    { slug: 'swim_instructor', icon: 'swim', color: 'blue', name: 'Swimming Instructor', system: true, auto: false, sort: 87, ...(swim ? { held_only: true } : {}) },
    { slug: 'run_for_her', icon: 'ribbon', color: 'pink', name: 'Run for Her', system: true, auto: true, sort: 92, ...('run_for_her' in extra ? { held_only: extra.run_for_her } : {}) },
    { slug: 'first_lap', icon: 'flag', color: 'green', name: 'First Lap', system: true, auto: true, sort: 100, ...('first_lap' in extra ? { held_only: extra.first_lap } : {}) },
  ];

  test('Swimming Instructor is out of sight for a rider who does not hold it, with the switch and on a database without it', async ({ page }) => {
    for (const swim of [true, false]) {
      await rider(page, { 'rpc:customer_my_badges': [], 'rpc:badge_catalog': visCat(swim) });
      await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0&&S._bdgMine&&!S._bdgMine.busy');
      await page.locator('#mr-badges-more').click();
      await expect.poll(() => scoutNames(page)).toEqual(['First Lap', 'Marshal']); // Run for Her stays out too, as before
      await expect(page.locator('#tab-account')).not.toContainText('Swimming Instructor');
      expect(await page.evaluate(`_bdrChoices(_mrBadgeList(S.loggedIn)).map(x=>x.b.slug)`)).toEqual(['marshal']);
    }
  });

  test('Swimming Instructor shows to its holder: the swimmer on the blue medal, and what it is for', async ({ page }) => {
    const held = { slug: 'swim_instructor', icon: 'swim', color: 'blue', name: 'Swimming Instructor', system: true, note: null, at: '2026-09-01T10:00:00Z' };
    await rider(page, { 'rpc:customer_my_badges': [held], 'rpc:badge_catalog': visCat(true) });
    await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0&&S._bdgMine&&!S._bdgMine.busy');
    await expect.poll(() => scoutNames(page)).toEqual(['Swimming Instructor', 'First Lap']);
    const chip = page.locator('#tab-account .mr-badge', { hasText: 'Swimming Instructor' });
    await expect(chip).not.toHaveClass(/locked/);
    await expect(chip.locator('svg.bdg-m.bdc-blue')).toHaveCount(1);
    expect(await page.evaluate(`BDG_GLYPH.swim===undefined`)).toBe(false);
    await chip.click();
    await expect(page.locator('#badge-pop .badge-pop-about')).toContainText('who teach others to swim');
  });

  test('the switch decides for every badge: one switched on shows greyed and can be asked for, one switched off only to its holders', async ({ page }) => {
    // Run for Her switched on (it starts off), Marshal and First Lap switched off.
    await rider(page, { 'rpc:customer_my_badges': [], 'rpc:badge_catalog': visCat(true, { run_for_her: false, marshal: true, first_lap: true }) });
    await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0&&S._bdgMine&&!S._bdgMine.busy');
    await page.locator('#mr-badges-more').click();
    // First Lap is switched off but this rider earned it by riding, so it still shows to them.
    await expect.poll(() => scoutNames(page)).toEqual(['First Lap', 'Run for Her']);
    await expect(page.locator('#tab-account .mr-badges-n')).toHaveText('1/2');
    expect(await page.evaluate(`_mrBadgeList(S.loggedIn).filter(x=>x.on).map(x=>x.b.slug)`)).toEqual(['first_lap']);
    expect(await page.evaluate(`_bdrChoices(_mrBadgeList(S.loggedIn)).map(x=>x.b.slug)`)).toEqual(['run_for_her']);
  });
});

// The ride badges added 2026-09-29, read straight off _mrBadges with made-up rides dated from today.
test.describe('@customer:account ride badges from the research', () => {
  const setup = `(()=>{
    const day=n=>new Date(Date.now()+n*864e5).toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});
    window.__ses=(id,d,kind)=>({id,session_date:d,day:'Friday',status:'closed',event_kind:kind&&kind!=='jcc'?'community':null,ride_kind:kind==='jcc'?null:kind});
    window.__e=(sid,d,status,extra)=>Object.assign({id:sid+Math.random(),sessionId:sid,sessionDate:d,status:status||'done',paid:true,customerId:'c1',queueNum:5},extra||{});
    window.__day=day;
    window.__run=(entries,sessions,seasons)=>{S.sessions=sessions;const L=_mrBadges(entries,entries.filter(_bdgRode),seasons||[]);return Object.fromEntries(L.map(r=>[r.s,{on:!!r.on,p:r.p||null,hide:!!r.hide}]));};
  })()`;
  type Got = Record<string, { on: boolean; p: string | null; hide: boolean }>;
  const ev = (page: Page, expr: string) => page.evaluate(expr) as Promise<Got>;
  async function page0(page: Page) {
    await stubSupabase(page, { sessions: [], queue_entries: [] });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(setup);
  }
  const nights = (spec: [number, string, string?][]) => `(()=>{const S_=[],E=[];${JSON.stringify(spec)}.forEach(([n,kind,st],i)=>{const d=__day(n),id='s'+i;S_.push(__ses(id,d,kind));E.push(__e(id,d,st));});return [E,S_];})()`;

  test('a returned ride counts only once it is marked paid (the owner, 2026-10-02)', async ({ page }) => {
    await page0(page);
    const r = await ev(page, `(()=>{const E=[],S_=[];[-30,-23,-16,-9,-2].forEach((n,i)=>{const d=__day(n),id='s'+i;S_.push(__ses(id,d,'jcc'));E.push(__e(id,d,'done',{paid:false,typePreference:'Road Carbon'}));});return __run(E,S_);})()`);
    expect(r.first_lap.on).toBe(false);
    expect(r.regular).toEqual({ on: false, p: '0/5', hide: false });
    expect(r.carbon.on).toBe(false);
    // A bike owner pays nothing: checked in is enough.
    const own = await ev(page, `(()=>{const d=__day(-3);return __run([__e('s0',d,'done',{paid:false,typePreference:'Own'})],[__ses('s0',d,'jcc')]);})()`);
    expect(own.first_lap.on).toBe(true);
    const ownNo = await ev(page, `(()=>{const d=__day(-3);return __run([__e('s0',d,'noshow',{paid:false,typePreference:'Own'})],[__ses('s0',d,'jcc')]);})()`);
    expect(ownNo.first_lap.on).toBe(false);
    // The Saturday ride is free: nothing to mark, so it counts.
    const free = await ev(page, `(()=>{const d=__day(-3);return __run([__e('s0',d,'done',{paid:false})],[__ses('s0',d,'saturday')]);})()`);
    expect(free.first_lap.on).toBe(true);
  });

  test('a night never closed out still counts for its paid riders once the day is over (the user, 2026-12-30)', async ({ page }) => {
    await page0(page);
    const one = (n: number, extra: string, kind = 'jcc') => ev(page, `(()=>{const d=__day(${n});return __run([__e('s0',d,'active',${extra})],[__ses('s0',d,'${kind}')]);})()`);
    expect((await one(-3, '{}')).first_lap.on).toBe(true);
    expect((await one(-3, '{paid:false}')).first_lap.on).toBe(false);            // still owes
    expect((await one(-3, '{paid:false}', 'saturday')).rolling_start.on).toBe(true); // a free ride has nothing to pay
    expect((await one(0, '{}')).first_lap.on).toBe(false);                      // tonight: still riding
    const wait = await ev(page, `(()=>{const d=__day(-3);return __run([__e('s0',d,'waiting')],[__ses('s0',d,'jcc')]);})()`);
    expect(wait.first_lap.on).toBe(false);                                       // never checked in
  });

  test('Back on Track is a surprise: hidden until a ride two months after the last', async ({ page }) => {
    await page0(page);
    const near = await ev(page, `(()=>{const[E,S_]=${nights([[-40, 'jcc'], [-10, 'jcc']])};return __run(E,S_);})()`);
    expect(near.back_on_track).toEqual({ on: false, p: null, hide: true });
    const back = await ev(page, `(()=>{const[E,S_]=${nights([[-100, 'jcc'], [-20, 'jcc']])};return __run(E,S_);})()`);
    expect(back.back_on_track.on).toBe(true);
  });

  test('Safety Car forgives one quiet week in four; Hot Streak keeps a run that has ended', async ({ page }) => {
    await page0(page);
    // Five weeks with a quiet one inside: forgiven, but five is not six.
    const five = await ev(page, `(()=>{const[E,S_]=${nights([[-28, 'jcc'], [-21, 'jcc'], [-7, 'jcc'], [0, 'jcc']])};return __run(E,S_);})()`);
    expect(five.safety_car).toEqual({ on: false, p: '5/6', hide: false });
    // Six weeks, the fourth quiet: forgiven, so the run spans six.
    const six = await ev(page, `(()=>{const[E,S_]=${nights([[-35, 'jcc'], [-28, 'jcc'], [-21, 'jcc'], [-7, 'jcc'], [0, 'jcc']])};return __run(E,S_);})()`);
    expect(six.safety_car.on).toBe(true);
    const six2 = await ev(page, `(()=>{const[E,S_]=${nights([[-42, 'jcc'], [-35, 'jcc'], [-28, 'jcc'], [-14, 'jcc'], [-7, 'jcc'], [0, 'jcc']])};return __run(E,S_);})()`);
    expect(six2.safety_car.on).toBe(true);
    expect(six2.endurance.hide).toBe(false);
    // Two quiet weeks inside four end it.
    const broken = await ev(page, `(()=>{const[E,S_]=${nights([[-49, 'jcc'], [-42, 'jcc'], [-28, 'jcc'], [-14, 'jcc'], [-7, 'jcc'], [0, 'jcc']])};return __run(E,S_);})()`);
    expect(broken.safety_car.on).toBe(false);
    expect(broken.endurance.hide).toBe(false); // every tier shows from the start since 2026-09-29
    // Three weeks running, half a year ago and nothing since: Hot Streak stays earned.
    const old = await ev(page, `(()=>{const[E,S_]=${nights([[-200, 'jcc'], [-193, 'jcc'], [-186, 'jcc']])};return __run(E,S_);})()`);
    expect(old.streak.on).toBe(true);
    expect(old.streak.p).toBe('0/3');
  });

  test('Triple Crown, the Saturday ladder (1, 5, 10, 25, 50, 100), Works Team, counted in ride nights', async ({ page }) => {
    await page0(page);
    const r = await ev(page, `(()=>{const[E,S_]=${nights([[-60, 'jcc'], [-50, 'saturday'], [-43, 'saturday'], [-36, 'saturday'], [-29, 'saturday'], [-22, 'saturday'], [-15, 'petromin'], [-8, 'petromin']])};
      E.push(__e('s1',__day(-50),'done'),__e('s1',__day(-50),'done'),__e('s1',__day(-50),'done')); // a party of four on one night
      return __run(E,S_);})()`);
    expect(r.triple_crown.on).toBe(true);
    // The Saturday social ride ladder (the owner, 2026-10-03): five Saturdays, the party of four once.
    expect(r.rolling_start).toEqual({ on: true, p: '1/1', hide: false });
    expect(r.slipstream).toEqual({ on: true, p: '5/5', hide: false });
    expect(r.paceline).toEqual({ on: false, p: '5/10', hide: false });
    expect(r.peloton).toEqual({ on: false, p: '5/25', hide: false }); // shown before its tier since 2026-09-29
    expect(r.grand_tour).toEqual({ on: false, p: '5/50', hide: false });
    expect(r.hall_of_fame).toEqual({ on: false, p: '5/100', hide: false });
    expect(r.works_team).toEqual({ on: false, p: '2/3', hide: false });
    const none = await ev(page, `(()=>{const[E,S_]=${nights([[-10, 'jcc']])};return __run(E,S_);})()`);
    expect(none.rolling_start).toEqual({ on: false, p: '0/1', hide: false });
    expect(none.slipstream).toEqual({ on: false, p: '0/5', hide: false });
    expect(none.works_team).toEqual({ on: false, p: '0/3', hide: false });
    expect(none.triple_crown).toEqual({ on: false, p: '1/3', hide: false });
  });

  // The distance ladder (the owner, 2026-10-16: "the distance in one ride not the total"): the longest Saturday ride
  // ridden - 20 Beginners, 40 Intermediates, or the ride's own (_km in its slots) - never the rides added up.
  test('the distance ladder (20, 40, 70, 100 km) is the longest single ride ridden: Saturday by group, any other bike ride by its distance', async ({ page }) => {
    await page0(page);
    const km = (expr: string) => ev(page, `(()=>{const r=${expr};return Object.fromEntries(['km20','km40','km70','km100'].map(s=>[s,r[s].on]));})()`);
    const run = (spec: [string, string?, object?][]) => km(`(()=>{const S_=[],E=[];${JSON.stringify(spec)}.forEach(([g,st,slots],i)=>{const d=__day(-7*(i+1)),id='k'+i;
      S_.push(Object.assign(__ses(id,d,'saturday'),slots?{bike_slots:JSON.stringify(slots)}:{}));E.push(__e(id,d,st||'done',g?{rideGroup:g}:{}));});return __run(E,S_);})()`);
    expect(await run([['beg']])).toEqual({ km20: true, km40: false, km70: false, km100: false });
    expect(await run([['int']])).toEqual({ km20: true, km40: true, km70: false, km100: false });
    expect(await run([['beg', 'noshow'], ['beg', 'cancelled']])).toEqual({ km20: false, km40: false, km70: false, km100: false });
    expect(await run([['beg'], ['beg'], ['']])).toEqual({ km20: true, km40: false, km70: false, km100: false }); // three 20 km rides are not 60 km; no group: the Beginners' 20
    expect(await run([['int'], ['int'], ['int']])).toEqual({ km20: true, km40: true, km70: false, km100: false });
    expect(await run([['int', 'done', { _km: { int: 35 } }]])).toEqual({ km20: true, km40: false, km70: false, km100: false }); // the ride's own distance
    expect(await run([['int', 'done', { _km: { int: 72 } }]])).toEqual({ km20: true, km40: true, km70: true, km100: false });
    expect(await run([['int', 'done', { _km: { int: 100 } }]])).toEqual({ km20: true, km40: true, km70: true, km100: true });
    // A party on one night counts the night once; circuit nights add nothing.
    const party = await ev(page, `(()=>{const d=__day(-7),S_=[__ses('p',d,'saturday'),__ses('j',__day(-3),'jcc')];
      const E=[__e('p',d,'done',{rideGroup:'int'}),__e('p',d,'done',{rideGroup:'int'}),__e('j',__day(-3),'done')];return __run(E,S_);})()`);
    expect(party.km40).toEqual({ on: true, p: '40/40', hide: false });
    expect(party.km70).toEqual({ on: false, p: '40/70', hide: false });
    // Any bike ride counts, any day (the owner, 2026-10-17: "open for all sessions or anytime"): a circuit or a
    // Petromin night brings the distance staff gave it (_km.all); none given, none counted; a run never counts.
    const any = (kind: string, slots?: object, st = 'done') => km(`(()=>{const d=__day(-3),S_=[Object.assign(__ses('a',d,'${kind}'),${JSON.stringify(slots || null)}?{bike_slots:${JSON.stringify(JSON.stringify(slots || {}))}}:{})];
      return __run([__e('a',d,'${st}')],S_);})()`);
    expect(await any('jcc')).toEqual({ km20: false, km40: false, km70: false, km100: false });
    expect(await any('jcc', { _time: '17:00 - 19:00', _total: 10, _km: { all: 45 } })).toEqual({ km20: true, km40: true, km70: false, km100: false });
    expect(await any('petromin', { _km: { all: 72 } })).toEqual({ km20: true, km40: true, km70: true, km100: false });
    expect(await any('jcc', { _km: { all: 45 } }, 'noshow')).toEqual({ km20: false, km40: false, km70: false, km100: false });
    expect(await any('runher', { _km: { all: 30 } })).toEqual({ km20: false, km40: false, km70: false, km100: false });
  });

  test('Perfect Week is every session of a week ridden; Perfect Month is four in a row, a thin week skipped', async ({ page }) => {
    await page0(page);
    // Weeks run Sunday to Saturday. w5..w1 are past weeks, w0 this one.
    const plan = (missW2: boolean, weeks = true) => `(()=>{
      const add=(d,n)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
      const t=todayStr(),w0=add(t,-new Date(t+'T00:00:00Z').getUTCDay()),w=n=>add(w0,-7*n);
      S._bdgWeeks=${weeks}?[
        {w:w(5),ids:['a5','b5']},              // ridden both
        {w:w(4),ids:['a4']},                   // one session: left out, breaks nothing
        {w:w(3),ids:['a3','b3']},              // ridden both
        {w:w(2),ids:['a2','b2','swim2']},      // a swim counts too
        {w:w(1),ids:['a1','b1']},              // ridden both
        {w:w0,ids:['a0','b0','c0']},           // this week: one of three so far
      ]:undefined;
      const E=[['a5',w(5)],['b5',add(w(5),2)],['a3',w(3)],['b3',add(w(3),2)],['a2',w(2)],['b2',add(w(2),2)],${missW2 ? '' : "['swim2',add(w(2),4)],"}['a1',w(1)],['b1',add(w(1),2)],['a0',w0]].map(([id,d])=>__e(id,d));
      return __run(E,[]);})()`;
    const all = await ev(page, plan(false));
    expect(all.perfect_week).toEqual({ on: true, p: '1/3', hide: false });
    expect(all.perfect_month).toEqual({ on: true, p: '4/4', hide: false }); // this week under way breaks nothing
    const missed = await ev(page, plan(true));
    expect(missed.perfect_week.on).toBe(true);
    expect(missed.perfect_month).toEqual({ on: false, p: '1/4', hide: false }); // the missed swim ended the run
    const unknown = await ev(page, plan(false, false));
    expect(unknown.perfect_week).toEqual({ on: false, p: null, hide: false }); // no badge_weeks: nothing can be told
    expect(unknown.perfect_month).toEqual({ on: false, p: null, hide: false });
  });

  test('Clean Sheet is ten nights in a row with no no-show, and stays earned', async ({ page }) => {
    await page0(page);
    const spec: [number, string, string?][] = [];
    for (let i = 0; i < 10; i++) spec.push([-100 + i * 7, 'jcc']);
    spec.push([-20, 'jcc', 'noshow'], [-10, 'jcc'], [-5, 'jcc', 'cancelled']);
    const r = await ev(page, `(()=>{const[E,S_]=${nights(spec)};return __run(E,S_);})()`);
    expect(r.clean_sheet).toEqual({ on: true, p: '1/10', hide: false });
    const short = await ev(page, `(()=>{const[E,S_]=${nights([[-30, 'jcc'], [-20, 'jcc', 'noshow'], [-10, 'jcc']])};return __run(E,S_);})()`);
    expect(short.clean_sheet.on).toBe(false);
  });

  test('a dated badge counts the nights inside one window, and shows all year with its next window', async ({ page }) => {
    await page0(page);
    const rule = (from: string, to: string, rides: number) => `{slug:'bd_cx',system:false,icon:'moon',color:'purple',name:'Late Loop',rule:{rides:${rides},windows:[{from:${from},to:${to}}]}}`;
    const open = await ev(page, `(()=>{const[E,S_]=${nights([[-3, 'jcc'], [-40, 'jcc']])};return __run(E,S_,[${rule("__day(-5)", "__day(5)", 2)}]);})()`);
    expect(open.bd_cx).toEqual({ on: false, p: '1/2', hide: false });
    const done = await ev(page, `(()=>{const[E,S_]=${nights([[-3, 'jcc'], [-4, 'jcc']])};return __run(E,S_,[${rule("__day(-5)", "__day(5)", 2)}]);})()`);
    expect(done.bd_cx.on).toBe(true);
    const far = await ev(page, `(()=>{const[E,S_]=${nights([[-3, 'jcc']])};return __run(E,S_,[${rule("__day(90)", "__day(99)", 1)}]);})()`);
    expect(far.bd_cx).toEqual({ on: false, p: '0/1', hide: false });
    // Every year, across New Year: a ride on 3 January counts for the window 12-15 to 01-15.
    const yearly = await page.evaluate(`(()=>{const y=+__day(0).slice(0,4)-1,d=y+'-01-03';S.sessions=[__ses('w',d,'jcc')];const E=[__e('w',d)];
      const L=_mrBadges(E,E.filter(_rideCompleted),[{slug:'bd_cy',system:false,rule:{rides:1,windows:[{from:'12-15',to:'01-15'}]}}]);return L.find(r=>r.s==='bd_cy').on;})()`);
    expect(yearly).toBe(true);
  });

  test('the rider sees a dated badge that is open, with its window in the popup', async ({ page }) => {
    const now = new Date();
    const d = (n: number) => new Date(now.getTime() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
    await stubSupabase(page, {
      sessions, queue_entries: [rated(row('q1', P1, 2, 'Spec Rider', 'c1', 'done', true))],
      'rpc:badge_seasons': [{ slug: 'bd_cloop', icon: 'moon', color: 'purple', name: 'Late Loop', description: 'Two late rides', system: false, rule: { rides: 2, windows: [{ from: d(-5), to: d(5) }] } }],
    });
    await loginCustomer(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('account','badges')`); // the badges are the account's Badges part (2026-11-09)
    await page.locator('#mr-badges-more').click();
    const chip = page.locator('#tab-account .mr-badge', { hasText: 'Late Loop' });
    await expect(chip).toContainText('1/2');
    await expect(chip).toHaveClass(/locked/);
    await chip.click();
    await expect(page.locator('#badge-pop')).toContainText('On now, until');
    await expect(page.locator('#badge-pop')).toContainText('Two late rides');
  });
});

test.describe('@staff:community badge visibility switch', () => {
  // Every badge has a "Customers and members see it" switch (the user, 2026-11-12): off, only its holders see it.
  const withVis = badges.map((b) => ({ ...b, held_only: b.id === 'bd_champion' }));
  const swim = { id: 'bd_swim_instructor', slug: 'swim_instructor', icon: 'swim', color: 'blue', name: 'Swimming Instructor', system: true, auto: false, retired: false, sort: 87, held_only: true };
  const sw = (page: Page, id: string) => page.locator(`#tab-community .bdg-row[data-badge="${id}"] .bdg-vis input[role="switch"]`);

  test('the section\'s search finds a badge by its name or its description, and stays through a repaint', async ({ page }) => {
    await staff(page);
    await community(page, 'badges');
    const q = page.locator('#bdg-sq'), rows = page.locator('#tab-community .bdg-row:visible'), none = page.locator('#bdg-sq-none');
    await expect(rows).toHaveCount(4);
    await expect(none).toBeHidden();
    await q.fill('marsh'); // the name
    await expect(rows).toHaveCount(1);
    await expect(rows).toHaveAttribute('data-badge', 'bd_marshal');
    await q.fill('late ride'); // the description alone
    await expect(rows).toHaveCount(1);
    await expect(rows).toHaveAttribute('data-badge', 'bd_cnight');
    await q.fill('بومة'); // a made badge's Arabic name
    await expect(rows).toHaveAttribute('data-badge', 'bd_cnight');
    await page.evaluate('renderCommunity()');
    await expect(q).toHaveValue('بومة');
    await expect(q).toBeFocused();
    await expect(rows).toHaveCount(1);
    await q.fill('zzqqxx');
    await expect(rows).toHaveCount(0);
    await expect(none).toBeVisible();
    await q.fill('');
    await expect(rows).toHaveCount(4);
    await expect(none).toBeHidden();
  });

  test('each badge row has the switch; an admin turns it off and on, and each write is the badge\'s held_only', async ({ page }) => {
    await staff(page, { badges: [...withVis, swim] });
    await community(page, 'badges');
    await expect(page.locator('#tab-community .bdg-vis')).toHaveCount(5);
    await expect(page.locator('#tab-community .bdg-row[data-badge="bd_marshal"] .bdg-vis')).toContainText('Customers and members see it');
    await expect(sw(page, 'bd_marshal')).toBeChecked();
    await expect(sw(page, 'bd_champion')).not.toBeChecked();
    await expect(sw(page, 'bd_swim_instructor')).not.toBeChecked();
    await expect(page.locator('#tab-community .bdg-row[data-badge="bd_swim_instructor"] svg.bdg-m.bdc-blue')).toHaveCount(1);
    await expect(page.locator('#tab-community .bdg-row[data-badge="bd_swim_instructor"]')).toContainText('Swimming Instructor');
    await expect(page.locator('#tab-community .bdg-row[data-badge="bd_swim_instructor"]').getByRole('button', { name: 'Give to a rider' })).toHaveCount(1);

    const sent = writes(page, 'badges');
    await sw(page, 'bd_marshal').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].method()).toBe('PATCH');
    expect(sent[0].url()).toContain('id=eq.bd_marshal');
    expect(sent[0].postDataJSON()).toEqual({ held_only: true });
    await expect(sw(page, 'bd_marshal')).not.toBeChecked();
    await expect(page.locator('.toast').last()).toContainText('Marshal: Only its holders see it');

    await sw(page, 'bd_swim_instructor').click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1].url()).toContain('id=eq.bd_swim_instructor');
    expect(sent[1].postDataJSON()).toEqual({ held_only: false });
    await expect(sw(page, 'bd_swim_instructor')).toBeChecked();
  });

  test('before the database has the column, the switch shows the app\'s own start and says it is waiting, writing nothing', async ({ page }) => {
    const noCol: Record<string, unknown> = { ...swim }; delete noCol.held_only;
    await staff(page, { badges: [...badges, noCol] });
    await community(page, 'badges');
    await expect(sw(page, 'bd_marshal')).toBeChecked();
    await expect(sw(page, 'bd_swim_instructor')).not.toBeChecked(); // BDG_HELD_ONLY
    const sent = writes(page, 'badges');
    await sw(page, 'bd_marshal').click();
    await expect(page.locator('.toast').last()).toContainText('Waiting for the database update');
    await expect(sw(page, 'bd_marshal')).toBeChecked();
    expect(sent.length).toBe(0);
  });

  test('staff who are not admins see the switch but cannot turn it', async ({ page }) => {
    await staff(page, { badges: [...withVis, swim] });
    await community(page, 'badges');
    await page.evaluate(`S.staffRole='frontdesk';renderCommunity()`);
    await expect(sw(page, 'bd_marshal')).toBeDisabled();
    await expect(sw(page, 'bd_marshal')).toBeChecked();
  });
});

test.describe('@staff:community dated badges', () => {
  const dated = [...badges, { id: 'bd_winter_series', slug: 'winter_series', icon: 'snow', color: 'blue', name: 'Winter Series', system: true, auto: true, retired: false, sort: 280, rule: { rides: 6, windows: [{ from: '12-01', to: '02-29' }] } }];
  test('an admin moves a season\'s dates; a date that is not one is refused before any write', async ({ page }) => {
    await staff(page, { badges: dated });
    await community(page, 'badges');
    const tab = page.locator('#tab-community');
    const row = tab.locator('.bdg-row[data-badge="bd_winter_series"]');
    await expect(row.locator('.bdg-dated')).toContainText('12-01 – 02-29');
    await row.getByRole('button', { name: 'Edit' }).click();
    const form = tab.locator('.bdg-form');
    await expect(form.locator('.bdg-ico')).toHaveCount(0); // the app's own badge: its dates alone
    await expect(form.locator('#bdg-f-name')).toHaveCount(0);
    const sent = writes(page, 'badges');
    await form.getByRole('button', { name: '+ Add dates' }).click();
    await form.locator('#bdg-w-f-1').fill('2027-13-01');
    await form.locator('#bdg-w-t-1').fill('2027-01-10');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.toast').last()).toContainText('Check the dates');
    expect(sent.length).toBe(0);
    await form.locator('#bdg-w-f-1').fill('11-20');
    await form.locator('#bdg-w-t-1').fill('11-30');
    await form.locator('#bdg-f-rides').fill('5');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].method()).toBe('PATCH');
    expect(sent[0].postDataJSON()).toEqual({ rule: { rides: 5, windows: [{ from: '12-01', to: '02-29' }, { from: '11-20', to: '11-30' }] } });
    await expect(row.locator('.bdg-dated')).toContainText('11-20 – 11-30');
  });

  test('an admin\'s own badge given dates is earned by riding', async ({ page }) => {
    await staff(page);
    await community(page, 'badges');
    const tab = page.locator('#tab-community');
    const made = writes(page, 'badges');
    await tab.getByRole('button', { name: '+ New badge' }).click();
    const form = tab.locator('.bdg-form');
    await form.locator('#bdg-f-name').fill('National Day Ride');
    await form.getByRole('button', { name: '+ Add dates' }).click();
    await form.locator('#bdg-w-f-0').fill('2027-09-20');
    await form.locator('#bdg-w-t-0').fill('2027-09-26');
    await form.getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => made.length).toBe(1);
    expect(made[0].postDataJSON()).toMatchObject({ name: 'National Day Ride', auto: true, rule: { rides: 1, windows: [{ from: '2027-09-20', to: '2027-09-26' }] } });
  });
});

test.describe('@customer:account Race Ready and the about lines', () => {
  const full = { name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', height: 176, birth_date: '1995-04-02', country: 'Saudi Arabia', city: 'Jeddah', photo: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', type_preference: 'Road' };
  async function rider(page: Page, cust: Record<string, unknown>) {
    await stubSupabase(page, { sessions, queue_entries: [rated(row('q1', P1, 2, 'Spec Rider', 'c1', 'done', true))] });
    await loginCustomer(page, cust);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('account','badges')`); // the badges are the account's Badges part (2026-11-09)
  }

  test('a whole profile earns Race Ready: drawn special, and it pops up once when the rider\'s own save fills it', async ({ page }) => {
    await rider(page, { ...full, photo: '' });
    await page.waitForFunction('S._bdgMine&&!S._bdgMine.busy');
    const pop = page.locator('#badge-pop');
    await expect(pop).toHaveCount(0);
    // The photo was the last field: saved, Race Ready pops up (2026-11-09: only a save of the rider's own, _bdgProfNew).
    await page.evaluate(`_accPhotoSet(S.loggedIn,${JSON.stringify(full.photo)})`);
    await expect(pop).toContainText('New badge!');
    await expect(pop).toContainText('Race Ready');
    await expect(pop.locator('.badge-pop-box.special')).toHaveCount(1);
    await expect(pop.locator('svg.bdg-sp')).toHaveCount(1);
    await expect(pop.locator('.badge-pop-about')).toContainText('A complete profile helps us fit your bike');
    await pop.getByRole('button', { name: 'Close' }).click();
    const chip = page.locator('#tab-account .mr-badge', { hasText: 'Race Ready' });
    await expect(chip).toHaveClass(/special/);
    await expect(chip).not.toHaveClass(/locked/);
    await expect(chip.locator('svg.bdg-sp linearGradient')).toHaveCount(1);
    // Seen: a repaint does not pop it again.
    await page.evaluate(`renderAccount()`);
    await page.waitForTimeout(200);
    await expect(pop).toHaveCount(0);
  });

  test('a profile that arrives whole is no news: Race Ready is held, with no pop-up, on a device that never showed it (2026-11-09)', async ({ page }) => {
    await rider(page, full);
    await page.waitForFunction('S._bdgMine&&!S._bdgMine.busy');
    await page.evaluate(`renderAccount()`);
    await page.waitForTimeout(300);
    await expect(page.locator('#badge-pop')).toHaveCount(0);
    await expect(page.locator('#tab-account .mr-badge', { hasText: 'Race Ready' })).not.toHaveClass(/locked/);
  });

  test('every app badge explains itself, and Grid Regular says what the grid is', async ({ page }) => {
    await rider(page, {});
    await page.locator('#mr-badges-more').click();
    await page.locator('#tab-account .mr-badge', { hasText: 'Squad Captain' }).click();
    await expect(page.locator('#badge-pop .badge-pop-about')).not.toBeEmpty();
    await expect(page.locator('#badge-pop .badge-pop-d')).not.toBeEmpty();
    // Grid Regular, now a level of First Lap's ladder, keeps its own about and how-to lines
    await page.evaluate(`_bdgPopClose()`);
    expect(await page.evaluate(`[_bdgAbout({slug:'regular',system:true}),_bdgDesc({slug:'regular',system:true})]`)).toEqual([expect.stringContaining('the grid is where the bikes line up to start'), 'Completed 5 rides']);
    // Every badge the app knows has a name, a how-to line and an about line (check-i18n holds the
    // other nine languages to the same keys).
    const missing = await page.evaluate(`Object.values(BD_SYS).flatMap(([,,k])=>[k,k+'D',k+'A']).filter(k=>!LANG.en[k])`);
    expect(missing).toEqual([]);
  });
});

test.describe('@customer:account National Day 96', () => {
  const nd = { id: '2026-09-23-nd', day: 'Wednesday', session_date: '2026-09-23', capacity: 80, status: 'closed', created_at: 5, bike_slots: slots, ride_kind: 'snd96', event_kind: null };
  async function rider(page: Page, status: string) {
    await stubSupabase(page, { sessions: [...sessions, nd], queue_entries: [row('n1', nd.id, 7, 'Spec Rider', 'c1', status, false)] });
    await loginCustomer(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('account','badges')`); // the badges are the account's Badges part (2026-11-09)
  }
  test('a rider checked in on the National Day ride gets it, drawn in the greens; long over, it never pops up as new', async ({ page }) => {
    await rider(page, 'done'); // unpaid: it is attendance
    const pop = page.locator('#badge-pop');
    const chip = page.locator('#tab-account .mr-badge', { hasText: 'National Day 96' });
    await expect(chip).toHaveClass(/special sp-national/);
    await expect(chip.locator('svg.bdg-sp stop').first()).toHaveAttribute('stop-color', '#5fd99a');
    // 23 September is weeks behind: held, but no "New badge!" on a device that never showed it (2026-11-09)
    await page.evaluate(`renderAccount()`);
    await page.waitForTimeout(300);
    await expect(pop).toHaveCount(0);
    await chip.click();
    await expect(pop).toContainText('National Day 96');
    await expect(pop).not.toContainText('New badge!');
    await expect(pop.locator('.badge-pop-about')).toContainText('filled the Corniche in green');
    await expect(pop.locator('.badge-pop-box.special.sp-national')).toHaveCount(1);
  });
  test('a no-show on it never sees it', async ({ page }) => {
    await rider(page, 'noshow');
    await page.locator('#mr-badges-more').click(); // nothing earned: every badge is under Badges to earn
    await expect(page.locator('#tab-account .mr-badges')).toBeVisible();
    await expect(page.locator('#tab-account .mr-badge', { hasText: 'National Day 96' })).toHaveCount(0);
    await expect(page.locator('#badge-pop')).toHaveCount(0);
  });
});

// Badges earned by riding are worked out from the bookings, never stored, so the Badges page counted
// none of them: Carbon Club read 0 holders with 16 riders who had ridden carbon (the owner, 2026-10-02:
// "road carbon badge isnt awarded to anyone"). Their holders are the riders who earned them.
test('a badge earned by riding counts and lists the riders who earned it', async ({ page }) => {
  const carbon = { id: 'bd_carbon', slug: 'carbon', icon: 'bike', color: 'silver', name: 'Carbon Club', description: 'Rode a carbon road bike', system: true, auto: true, retired: false, sort: 110 };
  const rides = [...queue_entries,
    { ...row('q6', P1, 6, 'Lina Haddad', 'c1', 'done', true), type_preference: 'Road Carbon' },
    { ...row('q7', OLD, 3, 'Omar Saleh', 'c2', 'done', false), type_preference: 'Road Carbon' }]; // unpaid: not earned
  await staff(page, { badges: [...badges, carbon], queue_entries: rides });
  await page.waitForFunction(`getQueue().some(e=>e.id==='q6')`);
  await community(page, 'badges');
  const row_ = page.locator('#tab-community .bdg-row[data-badge="bd_carbon"]');
  await expect(row_).toContainText(/\b1 holder\b/);
  await row_.getByRole('button', { name: 'Holders' }).click();
  await expect(row_.locator('.bdg-hold')).toHaveText([/Lina Haddad\s*Earned by riding/]);
  // First Lap: everyone who has ridden and paid (Lina, Omar, and Sara on the older ride), none of them stored
  await expect(page.locator('#tab-community .bdg-row[data-badge="bd_first_lap"]')).toContainText('3 holders');
});

// Fuel Stop counts extras on a booking marked Paid, never ones added and left unpaid (the owner, 2026-10-02).
test('Fuel Stop needs the booking with the extras to be marked paid', async ({ page }) => {
  await staff(page);
  const fuel = (rows: string) => page.evaluate(`(()=>{const all=${rows}.map(entryFromDB);return _mrBadges(all,all.filter(_bdgRode),[],null).find(r=>r.s==='fuel').on;})()`);
  const r = (paid: boolean, status = 'done') => JSON.stringify([{ ...row('f1', P1, 1, 'Lina Haddad', 'c1', status, paid), addons: JSON.stringify([{ id: 'gel', qty: 1 }]) }]);
  expect(await fuel(r(false))).toBe(false);          // extras, not paid
  expect(await fuel(r(true))).toBe(true);            // extras, paid
  expect(await fuel(r(true, 'cancelled'))).toBe(false); // a cancelled booking's extras were never had
  // Paid for, not only added (the owner, 2026-10-07): handed over, charged, and not on the house.
  expect(await fuel(r(true, 'waiting'))).toBe(false);   // paid ahead, extras not yet handed over
  expect(await fuel(r(true, 'active'))).toBe(true);     // on the bike with them
  const house = JSON.stringify([{ ...row('f1', P1, 1, 'Lina Haddad', 'c1', 'done', true), price: 0, addons: JSON.stringify([{ id: 'gel', qty: 1 }]) }]);
  expect(await fuel(house)).toBe(false);                // marked paid at SAR 0: the rider paid nothing
  const free = JSON.stringify([{ ...row('f1', P1, 1, 'Lina Haddad', 'c1', 'done', true), addons: JSON.stringify([{ id: 'gel', qty: 1, p: 0 }]) }]);
  expect(await fuel(free)).toBe(false);                 // extras sold at no cost
});

// Squad Captain: three or more riders on one night, every one checked in and paid (the owner, 2026-10-07).
test('Squad Captain needs every rider of the party checked in and paid', async ({ page }) => {
  await staff(page);
  const squad = (rows: string) => page.evaluate(`(()=>{const all=${rows}.map(entryFromDB);return _mrBadges(all,all.filter(_bdgRode),[],null).find(r=>r.s==='squad').on;})()`);
  const party = (...st: [string, boolean][]) => JSON.stringify(st.map(([status, paid], i) => row('q' + i, P1, i + 1, 'Lina Haddad', 'c1', status, paid)));
  expect(await squad(party(['done', true], ['active', true], ['done', true]))).toBe(true);
  expect(await squad(party(['done', true], ['done', true]))).toBe(false);                     // two is not a squad
  expect(await squad(party(['done', true], ['done', true], ['done', false]))).toBe(false);    // one still owes
  expect(await squad(party(['done', true], ['done', true], ['waiting', true]))).toBe(false);  // one never checked in
  expect(await squad(party(['done', true], ['done', true], ['noshow', true]))).toBe(false);   // one did not come
  expect(await squad(party(['done', true], ['done', true], ['done', true], ['cancelled', false]))).toBe(true); // a cancelled rider is not in the party
});

// Front Row counts nights first in the queue that were ridden (the owner, 2026-10-12: "make sure all badges go for
// deserved holders"): a #1 who never came, or never paid, earned it before. Its levels: 1, 5, 10, 25 and 50 such nights.
test('Front Row is first in the queue on a ride ridden, then Pole Position 5, Pole Master 10, Grid Leader 25, Pole Legend 50', async ({ page }) => {
  await staff(page);
  const fr = (rows: string) => page.evaluate(`(()=>{const all=${rows}.map(entryFromDB);const r=_mrBadges(all,all.filter(_bdgRode),[],null);return['front_row','pole_position','pole_master','grid_leader','pole_legend'].map(s=>r.find(x=>x.s===s).on);})()`);
  const nights = (n: number, status = 'done', paid = true) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ ...row('f' + i, day(-3 - i * 7), 1, 'Lina Haddad', 'c1', status, paid) })));
  expect(await fr(nights(1, 'noshow'))).toEqual([false, false, false, false, false]);   // held #1, never came
  expect(await fr(nights(1, 'done', false))).toEqual([false, false, false, false, false]); // rode, never paid
  expect(await fr(nights(1))).toEqual([true, false, false, false, false]);
  expect(await fr(nights(4))).toEqual([true, false, false, false, false]);
  expect(await fr(nights(5))).toEqual([true, true, false, false, false]);
  expect(await fr(nights(10))).toEqual([true, true, true, false, false]);
  expect(await fr(nights(25))).toEqual([true, true, true, true, false]);
  expect(await fr(nights(50))).toEqual([true, true, true, true, true]);
});

// Bike Owner (the owner, 2026-10-12): staff give it, nothing in the bookings says who bought a bike from us; a
// carbon road bike is level 3 and brings Road Bike Owner and Bike Owner with it.
test('Carbon Owner brings Road Bike Owner and Bike Owner; the staff ladders climb the same way', async ({ page }) => {
  const own = [['bike_owner', 78], ['road_owner', 79], ['carbon_owner', 80], ['senior_marshal', 11], ['chief_marshal', 12]].map(([k, n]) => ({ id: 'bd_' + k, slug: k, icon: 'bike', color: 'green', name: String(k), system: true, auto: false, retired: false, sort: n }));
  const given = [['c1', 'bd_carbon_owner'], ['c3', 'bd_chief_marshal']].map(([c, b]) => ({ customer_id: c, badge_id: b, note: null, session_id: null, awarded_by: 'Malik', awarded_at: '2026-10-12T18:00:00Z' }));
  await staff(page, { badges: [...badges, ...own], customer_badges: [...customer_badges, ...given] });
  await community(page, 'badges');
  const holders = (id: string) => page.evaluate(`[..._bdgAllHolders(_bdgById('${id}'))].sort()`);
  expect(await holders('bd_bike_owner')).toEqual(['c1']);
  expect(await holders('bd_road_owner')).toEqual(['c1']);
  expect(await holders('bd_marshal')).toEqual(['c3']);
  expect(await holders('bd_senior_marshal')).toEqual(['c3']);
  await page.evaluate(`openAccountHistory('c1')`);
  await page.locator('#cust-modal .ah-tabs button', { hasText: 'Badges' }).click(); // drawn when its tab is picked (2026-12-17)
  await expect(page.locator('#cust-modal .bdg-strip .bdg-chip').first()).toHaveText('Carbon Owner · Level 3 of 3');
});

// A level given counts the levels under it in Accounts too (the owner, 2026-10-12: "give all the previous levels
// badges when a bigger or advanced level is earned"): the badges sort and filter read Chief Marshal as three.
test('Accounts counts a given ladder level with the levels under it', async ({ page }) => {
  const lv = [['senior_marshal', 11], ['chief_marshal', 12]].map(([k, n]) => ({ id: 'bd_' + k, slug: k, icon: 'shield', color: 'gold', name: String(k), system: true, auto: false, retired: false, sort: n }));
  await staff(page, { badges: [...badges, ...lv], customer_badges: [...customer_badges, { customer_id: 'c3', badge_id: 'bd_chief_marshal', note: null, session_id: null, awarded_by: 'Malik', awarded_at: '2026-10-12T18:00:00Z' }] });
  await community(page, 'accounts');
  expect(await page.evaluate(`['c1','c2','c3'].map(id=>_amBadgeN(_custById(id)))`)).toEqual([0, 1, 3]); // Chief Marshal: level 3 of 5
});

// Full review 2026-12-22, sql05-3: badge_weeks walks every session ever held. The staff read is whole once, then from the
// Sunday two weeks before the last read on; the weeks before it stay as held.
test('@staff:community the badge weeks are read whole once, then only the last weeks', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T09:00:00Z')); // a Wednesday
  await stubSupabase(page, { sessions: [], queue_entries: [], customers: [], bikes: [] });
  const sent: unknown[] = [];
  const all = [{ w: '2026-10-04', ids: ['a', 'b'] }, { w: '2026-11-29', ids: ['c', 'd'] }, { w: '2026-12-13', ids: ['e'] }];
  let gone = false;
  await page.route(/\/rest\/v1\/rpc\/badge_weeks/, (r) => {
    const b = (r.request().postDataJSON() || {}) as { p_since?: string }; sent.push(b);
    const head = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    if (gone && b.p_since) return r.fulfill({ status: 404, headers: head, body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.badge_weeks(p_since)' }) });
    return r.fulfill({ status: 200, headers: head, body: JSON.stringify(b.p_since ? [{ w: '2026-12-13', ids: ['e', 'f'] }] : all) });
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`typeof _bdgWeeksRead==='function'`);
  await page.evaluate(`S._bdgWkAt=0`); sent.length = 0;
  expect(await page.evaluate(`_bdgWeeksRead().then(w=>S._bdgWeeks=w)`)).toEqual(all);
  expect(await page.evaluate(`_bdgWeeksRead().then(w=>S._bdgWeeks=w)`)).toEqual([all[0], { w: '2026-12-13', ids: ['e', 'f'] }]);
  expect(sent).toEqual([{}, { p_since: '2026-11-29' }]);
  gone = true; // a database from before p_since: whole again, and not asked with it twice
  expect(await page.evaluate(`_bdgWeeksRead()`)).toEqual(all);
  expect(await page.evaluate(`_bdgWeeksRead()`)).toEqual(all);
  expect(sent.slice(2)).toEqual([{ p_since: '2026-11-29' }, {}, {}]);
});
