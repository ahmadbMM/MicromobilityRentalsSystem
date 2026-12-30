import { test, expect, type Page, type Request } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// Badge requests (the owner, 2026-11-08: "add a button on badges for customers to request a badge and adding a proof
// either a pdf or an image as optional and a comment too optional"; migration 20261108210000). A rider asks for any
// badge they do not hold (the owner's second round the same day: "each badge when clicking on it to have its details and
// request button if the customer didnt have it"; 20261108230000), from the Badges section or a badge's popup, with an
// optional comment and an optional picture or PDF; staff give or decline it in the Badge requests section ("make a
// dedicated section for it in staff website"), and the answer deletes the proof ("i want the images or pdfs attached in
// request a badge to be deleted after the approval or request of staff"). All Supabase traffic is stubbed. The stub answers the new table and
// functions as an empty database that has them (the rest of the suite sees nothing: no catalogue, no rows); the specs
// below about a database without them answer 404 themselves.

const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
// Three days back, but never the Defe ride's day (a done ride on 2026-10-24 earns Rode with Defe and pops up first).
const P1 = day(-3) === '2026-10-24' ? day(-4) : day(-3);
const slots = JSON.stringify({ _time: '21:00 - 23:00', _total: 40 });
const sessions = [{ id: P1, day: 'Friday', session_date: P1, capacity: 40, status: 'closed', created_at: 0, bike_slots: slots }];
const ride = { id: 'q1', session_id: P1, session_day: 'Friday', session_date: P1, queue_num: 2, name: 'Spec Rider', phone: '0551112222',
  customer_id: 'c1', status: 'done', paid: true, type_preference: 'Road', price: 115, walk_in: false, registered_at: '2026-09-01T10:00:00Z',
  rating_detail: { form: 'rental', s: { service: 10, bike: 10, experience: 10 } } };
const sys = (slug: string, sort: number, auto = false) => ({ slug, icon: 'flag', color: 'green', name: slug, system: true, auto, sort });
const catalog = [
  sys('marshal', 10), sys('senior_marshal', 11), sys('chief_marshal', 12),
  sys('first_lap', 90, true), sys('streak', 91, true), sys('safety_car', 92, true),
  sys('national_day_96', 95, true), // hidden until held: never offered
  sys('t100_sprint', 200), sys('t100', 201), sys('t100_run', 202),
  { slug: 'bd_cnight', icon: 'moon', color: 'purple', name: 'Night Owl', description: 'Rode a late ride', system: false, auto: false, sort: 500 },
];
// A 1x1 picture and a small PDF.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

const calls = (page: Page, re: RegExp) => {
  const out: Request[] = [];
  page.on('request', (r) => { if (r.method() !== 'GET' && re.test(new URL(r.url()).pathname)) out.push(r); });
  return out;
};

test.describe('@customer:account badge requests', () => {
  async function rider(page: Page, fx: Fixtures = {}) {
    await stubSupabase(page, { sessions, queue_entries: [ride], 'rpc:customer_my_badges': [], 'rpc:badge_catalog': catalog,
      'rpc:customer_my_badge_requests': [], 'rpc:customer_badge_request': { ok: true, id: 41 }, ...fx });
    await loginCustomer(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setCustTab('account','badges')`); // the badges are the account's Badges part (2026-11-09)
    await page.waitForFunction('S._bdgCat&&S._bdgCat.length>0&&S._bdrMine&&!S._bdrMine.busy');
  }
  const dlg = (page: Page) => page.locator('#confirm-modal .bdr-box');

  test('Request a badge: pick one staff give, a comment and a picture; it then waits on the badge', async ({ page }) => {
    await rider(page);
    const sent = calls(page, /\/rpc\/customer_badge_request$/);
    const host = page.locator('#mr-badges-host');
    await expect(host.locator('.mr-bdr-hint')).toHaveCount(0); // no hint line under the button, only the requests waiting (bug hunt 2026-11-18, css06-3)
    await host.getByRole('button', { name: 'Request a badge' }).click();
    await expect(dlg(page)).toHaveAttribute('aria-labelledby', 'bdr-title');
    // Every badge not held, earned by riding (First Lap is, by the one ride) or given by staff, every level not reached,
    // none hidden until held, and nothing picked until the rider picks.
    await expect(dlg(page).locator('#bdr-badge option')).toHaveText(['Choose a badge', 'Hot Streak · Level 1 of 3', 'Safety Car · Level 2 of 3',
      'Marshal · Level 1 of 5', 'Senior Marshal · Level 2 of 5',
      'Chief Marshal · Level 3 of 5', 'T100 Sprint Finisher · Level 1 of 2', 'T100 Finisher · Level 2 of 2', 'T100 Run Finisher', 'Night Owl']);
    await expect(dlg(page).getByRole('button', { name: 'Send request' })).toBeDisabled();
    await dlg(page).getByLabel('Badge', { exact: true }).selectOption('senior_marshal');
    await expect(dlg(page).locator('.bdr-pick')).toContainText('Senior Marshal');
    await dlg(page).getByLabel('Comment').fill('Swept 12 Saturday rides');
    await dlg(page).locator('input[type=file]').setInputFiles({ name: 'race.png', mimeType: 'image/png', buffer: PNG });
    await expect(dlg(page).locator('.bdr-file img.bdr-thumb')).toHaveCount(1);
    await expect(dlg(page).locator('.bdr-fname')).toHaveText('race.png');
    await expect(dlg(page).getByText('Choose another file')).toBeVisible();
    await dlg(page).getByRole('button', { name: 'Send request' }).click();
    await expect(dlg(page)).toHaveCount(0);
    expect(sent).toHaveLength(1);
    const b = sent[0].postDataJSON();
    expect(b).toMatchObject({ p_id: 'c1', p_token: 'tok-spec', p_badge: 'senior_marshal', p_comment: 'Swept 12 Saturday rides', p_proof_name: 'race.png' });
    expect(b.p_proof).toMatch(/^data:image\/jpeg;base64,/); // made small as a receipt is
    await expect(page.locator('.toast').last()).toContainText('Request sent. Our team will look at it.');
    await expect(host.locator('.mr-bdr-hint')).toHaveText('Requests waiting for our team: 1');
    await expect(host.getByRole('button', { name: 'Request a badge' })).toBeFocused();
    // The Marshal tile says it waits, and its popup names the level asked for.
    await page.locator('#mr-badges-more').click();
    const tile = host.locator('.mr-badge', { hasText: 'Marshal' });
    await expect(tile).toHaveAttribute('aria-label', /\(Requested\)$/);
    await tile.click();
    const pop = page.locator('#badge-pop');
    await expect(pop.locator('.badge-pop-reqst')).toContainText('Senior Marshal');
    await expect(pop.locator('.badge-pop-reqst')).toContainText('You asked for it on');
    await expect(pop.getByRole('button', { name: 'Close' })).toBeFocused();
    await pop.getByRole('button', { name: 'Change your request' }).click();
    await expect(page.locator('#badge-pop')).toHaveCount(0);
    await expect(dlg(page).locator('#bdr-badge')).toHaveValue('senior_marshal');
    await expect(dlg(page).locator('.bdr-was')).toContainText('Sending again replaces that request.');
    await dlg(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dlg(page)).toHaveCount(0);
  });

  test('a badge earned by riding, not held, shows its details and Request this badge; one held does not', async ({ page }) => {
    await rider(page);
    const sent = calls(page, /\/rpc\/customer_badge_request$/);
    const host = page.locator('#mr-badges-host');
    await host.locator('.mr-badge', { hasText: 'First Lap' }).click(); // earned by the one ride
    await expect(page.locator('#badge-pop .badge-pop-earned')).toBeVisible();
    await expect(page.locator('#badge-pop .badge-pop-req')).toHaveCount(0);
    await page.locator('#badge-pop').getByRole('button', { name: 'Close' }).click();
    await page.locator('#mr-badges-more').click();
    await host.locator('.mr-badge', { hasText: 'Hot Streak' }).click();
    const pop = page.locator('#badge-pop');
    await expect(pop.locator('.badge-pop-nm')).toHaveText('Hot Streak');
    await expect(pop.locator('.badge-lvl')).toHaveCount(2); // its details: the levels in the catalogue and what each asks
    await expect(pop.locator('.badge-lvl').first()).toContainText('Hot Streak');
    await pop.getByRole('button', { name: 'Request this badge' }).click();
    await expect(dlg(page).locator('#bdr-badge')).toHaveValue('streak');
    await dlg(page).getByRole('button', { name: 'Send request' }).click();
    await expect(dlg(page)).toHaveCount(0);
    expect(sent[0].postDataJSON()).toMatchObject({ p_badge: 'streak', p_comment: null, p_proof: null });
    await expect(host.locator('.mr-badge', { hasText: 'Hot Streak' })).toHaveAttribute('aria-label', /\(Requested\)$/);
  });

  test('a PDF goes as it is; a file that is not one, or one over 2 MB, is refused', async ({ page }) => {
    await rider(page);
    const sent = calls(page, /\/rpc\/customer_badge_request$/);
    await page.locator('#mr-badges-more').click();
    await page.locator('#mr-badges-host .mr-badge', { hasText: 'Night Owl' }).click();
    await page.locator('#badge-pop').getByRole('button', { name: 'Request this badge' }).click();
    await expect(dlg(page).locator('#bdr-badge')).toHaveValue('bd_cnight');
    const file = dlg(page).locator('input[type=file]');
    await file.setInputFiles({ name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('hello') });
    await expect(dlg(page).getByRole('alert')).toHaveText('This file can’t be sent. Choose a picture, or a PDF of 2 MB at most.');
    await file.setInputFiles({ name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([PDF, Buffer.alloc(2e6)]) });
    await expect(dlg(page).getByRole('alert')).toBeVisible();
    await file.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
    await expect(dlg(page).getByRole('alert')).toBeVisible();
    await file.setInputFiles({ name: 'cert.pdf', mimeType: 'application/pdf', buffer: PDF });
    await expect(dlg(page).getByRole('alert')).toHaveCount(0);
    await expect(dlg(page).locator('.bdr-file .bdr-doc svg')).toHaveCount(1);
    await expect(dlg(page).locator('.bdr-fname')).toHaveText('cert.pdf');
    await dlg(page).getByRole('button', { name: 'Remove' }).click();
    await expect(dlg(page).locator('.bdr-file')).toHaveCount(0);
    await dlg(page).locator('input[type=file]').setInputFiles({ name: 'cert.pdf', mimeType: 'application/pdf', buffer: PDF });
    await dlg(page).getByRole('button', { name: 'Send request' }).click();
    await expect(dlg(page)).toHaveCount(0);
    const b = sent[0].postDataJSON();
    expect(b).toMatchObject({ p_badge: 'bd_cnight', p_comment: null, p_proof_name: 'cert.pdf' });
    expect(b.p_proof).toBe('data:application/pdf;base64,' + PDF.toString('base64'));
  });

  test('a declined request says so with staff\'s note; a refused send keeps the dialog with the reason', async ({ page }) => {
    await rider(page, {
      'rpc:customer_my_badge_requests': [{ id: 7, slug: 't100', status: 'declined', at: '2026-10-30T10:00:00Z', decided_at: '2026-11-01T10:00:00Z', reply: 'Send the finisher certificate', proof_kind: null }],
      'rpc:customer_badge_request': { ok: false, error: 'limit' },
    });
    await page.locator('#mr-badges-more').click();
    await page.locator('#mr-badges-host .mr-badge', { hasText: 'T100 Sprint Finisher' }).click();
    const pop = page.locator('#badge-pop');
    await expect(pop.locator('.badge-pop-reqst')).toContainText('T100 Finisher');
    await expect(pop.locator('.badge-pop-reqst')).toContainText('Our team did not give it this time.');
    await expect(pop.locator('.badge-pop-req .badge-pop-note')).toHaveText('Send the finisher certificate');
    await pop.getByRole('button', { name: 'Ask again' }).click();
    await expect(dlg(page).locator('#bdr-badge')).toHaveValue('t100');
    await dlg(page).getByRole('button', { name: 'Send request' }).click();
    await expect(dlg(page).getByRole('alert')).toHaveText('You have 10 requests waiting. Our team needs to answer them first.');
    await expect(dlg(page).getByRole('button', { name: 'Send request' })).toBeEnabled();
  });

  test('without the database\'s side nothing offers a request, and Arabic reads its own words', async ({ page }) => {
    const gone = (fn: string) => ({ __rpcError: { status: 404, code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache` } });
    await rider(page, { 'rpc:customer_my_badge_requests': gone('customer_my_badge_requests'), 'rpc:customer_badge_request': gone('customer_badge_request') });
    await page.waitForFunction('S._bdrOff===true');
    await expect(page.locator('#mr-badges-host .mr-bdr')).toHaveCount(0);
    await page.locator('#mr-badges-more').click();
    await page.locator('#mr-badges-host .mr-badge', { hasText: 'Night Owl' }).click();
    await expect(page.locator('#badge-pop .badge-pop-req')).toHaveCount(0);
  });

  test('in Arabic the button and the dialog read Arabic', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await rider(page);
    await page.locator('#mr-badges-host').getByRole('button', { name: 'طلب وسام' }).click();
    await expect(dlg(page).locator('#bdr-title')).toHaveText('طلب وسام');
    await expect(dlg(page).getByRole('button', { name: 'إرسال الطلب' })).toBeDisabled();
  });
});

test.describe('@staff:community badge requests', () => {
  const customers = [
    { id: 'c1', name: 'Lina Haddad', email: 'lina.haddad@gmail.com', phone: '+966551876215', gender: 'female', created_at: '2026-06-10T09:00:00Z' },
    { id: 'c2', name: 'Omar Saleh', email: 'omar.saleh@gmail.com', phone: '+966551876216', gender: 'male', created_at: '2026-06-11T09:00:00Z' },
  ];
  const badges = [
    { id: 'bd_marshal', slug: 'marshal', icon: 'shield', color: 'orange', name: 'Marshal', system: true, auto: false, retired: false, sort: 10 },
    { id: 'bd_senior_marshal', slug: 'senior_marshal', icon: 'shield', color: 'orange', name: 'Senior Marshal', system: true, auto: false, retired: false, sort: 11 },
    { id: 'bd_t100', slug: 't100', icon: 'medal', color: 'gold', name: 'T100 Finisher', system: true, auto: false, retired: false, sort: 202 },
    { id: 'bd_streak', slug: 'streak', icon: 'flame', color: 'orange', name: 'Hot Streak', system: true, auto: true, retired: false, sort: 91 },
  ];
  const ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
  const requests = [
    { id: 1, customer_id: 'c1', badge_id: 'bd_senior_marshal', comment: 'Swept 12 rides', proof_kind: 'image', proof_name: 'race.png', status: 'pending', created_at: ago(2), decided_at: null, decided_by: null, reply: null },
    { id: 2, customer_id: 'c2', badge_id: 'bd_t100', comment: null, proof_kind: 'pdf', proof_name: 'cert.pdf', status: 'pending', created_at: ago(5), decided_at: null, decided_by: null, reply: null },
    { id: 3, customer_id: 'c2', badge_id: 'bd_marshal', comment: null, proof_kind: null, proof_name: null, status: 'declined', created_at: ago(90), decided_at: ago(80), decided_by: 'Malik', reply: 'Not yet' },
    { id: 4, customer_id: 'c1', badge_id: 'bd_streak', comment: 'Rode every week in October', proof_kind: 'image', proof_name: 'strava.png', status: 'given', created_at: ago(900), decided_at: ago(890), decided_by: 'Malik', reply: null },
  ];
  async function staff(page: Page, fx: Fixtures = {}, gone = false) {
    await stubSupabase(page, { sessions, customers, queue_entries: [], bikes: [], tags: [], customer_tags: [], staff_options: [], badges, customer_badges: [], badge_requests: requests, ...fx });
    // a database without the table (PGRST205)
    if (gone) await page.route(/\/rest\/v1\/badge_requests/, (r) => r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'PGRST205', message: "Could not find the table 'public.badge_requests' in the schema cache" }) }));
    // The proof, read alone by its id.
    await page.route(/\/rest\/v1\/badge_requests\?select=proof/, (r) => {
      const id = new URL(r.request().url()).searchParams.get('id')?.replace('eq.', '');
      const proof = id === '1' ? { proof: 'data:image/png;base64,' + PNG.toString('base64'), proof_name: 'race.png' }
        : id === '2' ? { proof: 'data:application/pdf;base64,' + PDF.toString('base64'), proof_name: 'cert.pdf' } : { proof: null, proof_name: null };
      return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify([proof]) });
    });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('badgereq')`);
    await page.waitForFunction('(Array.isArray(S._bdrRows)||S._bdrGone)&&S._bdgAt>0&&!S._bdgBusy');
  }
  const sec = (page: Page) => page.locator('#tab-badgereq');
  const row = (page: Page, id: number) => sec(page).locator(`.bdr-row[data-req="${id}"]`);
  const rail = (page: Page) => page.locator('#staff-tab-nav .tab-btn[data-stab="community"]'); // People's Community desk since 2026-11-30: the number rolls up onto People
  const pill = (page: Page, name: RegExp) => sec(page).locator('.filter-pill', { hasText: name });

  test('a section of its own at /badge-requests, its number on the rail; each proof opens; Give writes the badge and deletes the proof', async ({ page }) => {
    await staff(page);
    expect(new URL(page.url()).pathname).toBe('/people/badge-requests');
    await expect(rail(page)).toHaveAttribute('aria-current', 'page'); // a phone keeps the rail behind its menu
    await expect(rail(page).locator('.snav-lbl')).toContainText('People');
    await expect(rail(page).locator('.tab-badge')).toHaveAttribute('title', /Badge requests: Requests waiting: 2\b/);
    await expect(sec(page).locator('h1')).toHaveText('Badge requests');
    await expect(pill(page, /^Waiting/)).toHaveText('Waiting 2');
    await expect(pill(page, /^Waiting/)).toHaveAttribute('aria-pressed', 'true');
    await expect(pill(page, /^Given/)).toHaveText('Given 1');
    await expect(pill(page, /^Declined/)).toHaveText('Declined 1');
    await expect(sec(page).locator('.bdr-row')).toHaveCount(2);
    await expect(row(page, 1)).toContainText('Senior Marshal · Level 2 of 5');
    await expect(row(page, 1)).toContainText('Lina Haddad');
    await expect(row(page, 1).locator('.bdr-cmt')).toHaveText('Swept 12 rides');
    // Each request says what its badge is (the user, 2026-11-13: "on badge requests show me the description of every badge
    // requested"): the how-to line and, for an app badge, what it means; a badge staff made has its own words only.
    await expect(row(page, 1).locator('.bdr-desc')).toHaveText(['Led, swept or helped run 10 rides or events',
      'Senior marshals look after a whole stretch of the track. Given by the team after ten rides or events helped.']);
    await expect(row(page, 2).locator('.bdr-desc')).toHaveText(['Finished the 100km Triathlon at the Saudi Arabia T100 in Jeddah',
      'For crossing the finish line of the 100km Triathlon at the Saudi Arabia T100 in Jeddah: 2 km swim, 80 km bike and 18 km run, the distance the professionals race. Given by our team.']);
    expect(await page.evaluate(`_bdrDescHtml({id:'bd_x',system:false,name:'Beach clean',description:'Helped clean the beach <3'})`))
      .toBe('<span class="am-meta bdr-desc"><bdi>Helped clean the beach &lt;3</bdi></span>');

    await row(page, 1).getByRole('button', { name: 'View picture' }).click();
    const pf = page.locator('#confirm-modal .bdr-pf');
    await expect(pf.locator('img.vt-rc-img')).toHaveAttribute('src', /^data:image\/png;base64,/);
    await pf.getByRole('button', { name: 'Close' }).first().click();
    await row(page, 2).getByRole('button', { name: 'View PDF' }).click();
    await expect(pf.locator('.bdr-pf-doc')).toContainText('cert.pdf');
    await expect(pf.getByRole('link', { name: 'Open PDF' })).toHaveAttribute('href', /^blob:/);
    await expect(pf.getByRole('link', { name: 'Save file' })).toHaveAttribute('download', 'cert.pdf');
    await pf.getByRole('button', { name: 'Close' }).first().click();
    await expect(pf).toHaveCount(0);

    const answered = calls(page, /\/rest\/v1\/badge_requests$/), given = calls(page, /\/rest\/v1\/customer_badges$/);
    await row(page, 1).getByLabel('Note for the rider').fill('Thanks for sweeping');
    await row(page, 1).getByRole('button', { name: 'Give badge' }).click();
    await expect(page.locator('.toast').last()).toContainText('Badge given: Senior Marshal to Lina Haddad');
    // Given (the level and the one under it, the note with both), then claimed (still waiting) with the proof cleared.
    expect(answered).toHaveLength(1);
    const q = new URL(answered[0].url()).searchParams;
    expect([q.get('id'), q.get('status')]).toEqual(['eq.1', 'eq.pending']);
    expect(answered[0].postDataJSON()).toMatchObject({ status: 'given', reply: 'Thanks for sweeping', decided_by: 'Spec Staff', proof: null });
    expect(given).toHaveLength(1);
    const rows = given[0].postDataJSON();
    expect(rows.map((x: { badge_id: string }) => x.badge_id)).toEqual(['bd_senior_marshal', 'bd_marshal']);
    expect(rows[0]).toMatchObject({ customer_id: 'c1', note: 'Thanks for sweeping' });
    await expect(rail(page).locator('.tab-badge')).toHaveAttribute('title', /Badge requests: Requests waiting: 1\b/);
    await expect(row(page, 1)).toHaveCount(0); // no longer waiting
    await pill(page, /^Given/).click();
    await expect(pill(page, /^Given/)).toHaveText('Given 2');
    await expect(row(page, 1).locator('.bdr-chip.bdr-given')).toHaveText(/^Given .+ by Spec Staff$/);
    // An answered request's proof is gone: it says so, and nothing offers to open it.
    await expect(row(page, 1)).toContainText('Proof deleted');
    await expect(row(page, 1).getByRole('button', { name: 'View picture' })).toHaveCount(0);
    await expect(row(page, 4)).toContainText('Proof deleted');
    await pill(page, /^Declined/).click();
    await expect(row(page, 3).locator('.bdr-chip.bdr-declined')).toHaveText(/^Declined .+ by Malik$/);
    await expect(row(page, 3)).toContainText('Not yet');

    // Undo takes the badges back and the request waits again (its proof stays gone).
    await page.evaluate('doUndo()');
    await expect.poll(() => answered.length).toBe(2);
    expect(answered[1].postDataJSON()).toEqual({ status: 'pending', decided_at: null, decided_by: null, reply: null });
    await expect(rail(page).locator('.tab-badge')).toHaveAttribute('title', /Badge requests: Requests waiting: 2\b/);
    await pill(page, /^Waiting/).click();
    await page.route(/\/rest\/v1\/badge_requests\?select=proof/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify([{ proof: null, proof_name: 'race.png' }]) })); // the database cleared it with the answer
    await row(page, 1).getByRole('button', { name: 'View picture' }).click();
    await expect(page.locator('#confirm-modal .bdr-pf .vt-rc-wait')).toHaveText('This proof was deleted when the request was answered.');
  });

  test('Ironman 140.6 given from a request brings Ironman 70.3 with it, and the row says what the race is', async ({ page }) => {
    // the user, 2026-11-13: "let earning the full ironman automatically award the half ironman" (the database does it too:
    // trigger customer_badges_ironman_half, 20261114100000)
    const im = [
      { id: 'bd_ironman_1406', slug: 'ironman_1406', icon: 'ironman_1406', color: 'gold', name: 'Ironman 140.6 Finisher', system: true, auto: false, retired: false, sort: 88 },
      { id: 'bd_ironman_703', slug: 'ironman_703', icon: 'ironman_703', color: 'silver', name: 'Ironman 70.3 Finisher', system: true, auto: false, retired: false, sort: 89 },
    ];
    await staff(page, { badges: [...badges, ...im], badge_requests: [{ id: 7, customer_id: 'c1', badge_id: 'bd_ironman_1406', comment: 'Ironman Barcelona', proof_kind: null, proof_name: null, status: 'pending', created_at: ago(1), decided_at: null, decided_by: null, reply: null }] });
    await expect(row(page, 7)).toContainText('Ironman 140.6 Finisher · Level 2 of 2');
    await expect(row(page, 7).locator('.bdr-desc')).toHaveText(['Finished a full Ironman 140.6 triathlon',
      'For crossing the finish line of a full Ironman: a 3.8 km swim, 180 km on the bike and a 42.2 km run. Given by our team.']);
    await expect(row(page, 7).locator('svg.bdg-race path[fill="#e31837"]')).toHaveCount(1);
    const given = calls(page, /\/rest\/v1\/customer_badges$/);
    await row(page, 7).getByRole('button', { name: 'Give badge' }).click();
    await expect(page.locator('.toast').last()).toContainText('Badge given: Ironman 140.6 Finisher to Lina Haddad');
    expect(given).toHaveLength(1);
    const rows = given[0].postDataJSON();
    expect(rows.map((x: { badge_id: string }) => x.badge_id)).toEqual(['bd_ironman_1406', 'bd_ironman_703']);
    expect(rows[1]).toMatchObject({ customer_id: 'c1' });
  });

  test('Decline asks on a second tap and deletes the proof; a request another desk answered is left alone', async ({ page }) => {
    await staff(page);
    const answered = calls(page, /\/rest\/v1\/badge_requests$/);
    await row(page, 2).getByLabel('Note for the rider').fill('Send the official result');
    await row(page, 2).getByRole('button', { name: 'Decline' }).click();
    expect(answered).toHaveLength(0);
    await row(page, 2).getByRole('button', { name: 'Decline it?' }).click();
    await expect(page.locator('.toast').last()).toContainText('Request declined: T100 Finisher for Omar Saleh');
    expect(answered[0].postDataJSON()).toMatchObject({ status: 'declined', reply: 'Send the official result', proof: null });

    // Another desk answered the first one meanwhile: it reads answered before anything is written, nothing is given.
    const json = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    let reads = 0, raced = false; // raced: still waiting when read, answered by the time the claim goes
    await page.route(/\/rest\/v1\/badge_requests\?select=status&id=eq\.1/, (r) => r.fulfill({ status: 200, headers: json, body: JSON.stringify([{ status: raced && !reads++ ? 'pending' : 'declined' }]) }));
    await page.route(/\/rest\/v1\/badge_requests\?id=eq\.1/, (r) => r.request().method() === 'PATCH'
      ? r.fulfill({ status: 200, headers: json, body: '[]' }) : r.fallback());
    const given = calls(page, /\/rest\/v1\/customer_badges$/);
    await row(page, 1).getByRole('button', { name: 'Give badge' }).click();
    await expect(page.locator('.toast').last()).toContainText('Another staff member already answered this request.');
    expect(given).toHaveLength(0);

    // Answered while this tap's badge went in (the badge goes in before the claim, 2026-11-10): the claim comes back
    // empty and the badge is taken back, so a declined request leaves no badge.
    raced = true;
    await page.evaluate(`S._bdrRows=S._bdrRows.map(r=>r.id===1?{...r,status:'pending'}:r);renderBadgeRequests()`);
    await row(page, 1).getByRole('button', { name: 'Give badge' }).click();
    await expect.poll(() => given.map((q) => q.method())).toEqual(['POST', 'DELETE', 'DELETE']); // the level and the one it brought
    expect(given.slice(1).map((q) => new URL(q.url()).searchParams.get('customer_id'))).toEqual(['in.(c1)', 'in.(c1)']);
    await expect.poll(() => page.evaluate(`(S.custBadges||[]).some(x=>x.customer_id==='c1')`)).toBe(false);
  });

  test('a search, the badge, the proof and the order narrow the list; a badge earned by riding can be given', async ({ page }) => {
    await staff(page);
    await pill(page, /^All/).click();
    await expect(sec(page).locator('.bdr-row')).toHaveCount(4);
    if (!(await sec(page).locator('#bdr-q').isVisible())) await sec(page).locator('[data-srch="bdr"] .srch-btn').click(); // a phone folds the search into a button
    await sec(page).locator('#bdr-q').fill('omar');
    await expect(sec(page).locator('.bdr-row')).toHaveCount(2);
    await expect(sec(page).locator('#bdr-q')).toBeFocused();
    await sec(page).locator('#bdr-q').fill('october');
    await expect(sec(page).locator('.bdr-row')).toHaveCount(1);
    await expect(row(page, 4)).toContainText('Hot Streak');
    await sec(page).locator('#bdr-q').fill('');
    await sec(page).locator('[aria-controls="fm-bdr"]').click();
    await sec(page).getByLabel('Proof', { exact: true }).selectOption('no');
    await expect(sec(page).locator('.bdr-row')).toHaveCount(1);
    await expect(row(page, 3)).toBeVisible();
    await expect(sec(page).locator('[aria-controls="fm-bdr"]')).toContainText('(1)');
    await sec(page).getByLabel('Proof', { exact: true }).selectOption('');
    await sec(page).getByLabel('Badge', { exact: true }).selectOption('bd_t100');
    await expect(sec(page).locator('.bdr-row')).toHaveCount(1);
    await expect(row(page, 2)).toBeVisible();
    await sec(page).getByLabel('Badge', { exact: true }).selectOption('');
    await expect(sec(page).locator('.bdr-row').first()).toHaveAttribute('data-req', '1');
    await sec(page).getByLabel('Sort by').selectOption('old');
    await expect(sec(page).locator('.bdr-row').first()).toHaveAttribute('data-req', '4');
    await pill(page, /^Declined/).click();
    await sec(page).getByLabel('Badge', { exact: true }).selectOption('bd_t100');
    await expect(sec(page).locator('.bdr-st-none')).toHaveText('No requests match.');

    // A request for a badge earned by riding: staff give it as any other.
    const given = calls(page, /\/rest\/v1\/customer_badges$/);
    await page.evaluate(`S._bdrRows=S._bdrRows.map(r=>r.id===4?{...r,status:'pending',decided_at:null,decided_by:null}:r);_bdrV().f='pending';_bdrV().badge='';renderBadgeRequests()`);
    await row(page, 4).getByRole('button', { name: 'Give badge' }).click();
    await expect(page.locator('.toast').last()).toContainText('Badge given: Hot Streak to Lina Haddad');
    expect(given[0].postDataJSON().map((x: { badge_id: string }) => x.badge_id)).toEqual(['bd_streak']);
  });

  test('People > Badges no longer carries the requests; a list naming People names Badge requests', async ({ page }) => {
    await staff(page);
    await page.evaluate(`setStaffTab('community');S.communityTab='badges';renderCommunity()`);
    await expect(page.locator('#tab-community .bdg-row').first()).toBeVisible();
    await expect(page.locator('#tab-community .bdr-row')).toHaveCount(0);
    await expect(page.locator('#tab-community .cmy-nav .filter-pill', { hasText: 'Badges' })).toHaveText('Badges');
    expect(await page.evaluate(`JSON.stringify(_modIds(['community']))`)).toBe('["community","badgereq","ask","testimonials","chat","market","results"]'); // and Ask (2026-11-13), Testimonials (2026-11-18) and Chat (2026-11-20) and the Marketplace (2026-11-20), which come with People too
    expect(await page.evaluate(`ROLE_TABS.manager.includes('badgereq')&&ROLE_TABS.owner.includes('badgereq')&&!DESK_TABS.includes('badgereq')`)).toBe(true);
    // G then R opens it
    await page.locator('body').press('g');
    await page.locator('body').press('r');
    await page.waitForFunction(`S.staffTab==='badgereq'`);
  });

  // Hide (the owner, 2026-11-13: "add an option to hide badge requests in a hidden section"; 20261114120000).
  test('Hide moves a request under Hidden, out of its pill, All, the rail and the bell; Unhide and Undo bring it back', async ({ page }) => {
    await staff(page);
    const hid = calls(page, /\/rest\/v1\/badge_requests$/);
    await expect(pill(page, /^Hidden/)).toHaveText('Hidden');
    await row(page, 1).getByRole('button', { name: 'Hide', exact: true }).click();
    await expect(page.locator('.toast').last()).toContainText('Senior Marshal · Lina Haddad hidden');
    expect(hid).toHaveLength(1);
    expect(new URL(hid[0].url()).searchParams.get('id')).toBe('eq.1');
    expect(hid[0].postDataJSON()).toMatchObject({ hidden_by: 'Spec Staff' });
    expect(hid[0].postDataJSON().hidden_at).toBeTruthy();
    await expect(row(page, 1)).toHaveCount(0);
    await expect(pill(page, /^Waiting/)).toHaveText('Waiting 1');
    await expect(pill(page, /^All/)).toHaveText('All 3');
    await expect(pill(page, /^Hidden/)).toHaveText('Hidden 1');
    await expect(rail(page).locator('.tab-badge')).toHaveAttribute('title', /Badge requests: Requests waiting: 1\b/);
    expect(await page.evaluate(`_bdrWaitN()`)).toBe(1);

    // An answered one hides from its own pill too.
    await pill(page, /^Declined/).click();
    await row(page, 3).getByRole('button', { name: 'Hide', exact: true }).click();
    await expect(pill(page, /^Declined/)).toHaveText('Declined');
    await expect(sec(page).locator('.bdr-st-none')).toBeVisible();

    // Under Hidden: both, each saying when and by whom, a waiting one still answerable but not in the bulk selection.
    await pill(page, /^Hidden/).click();
    await expect(pill(page, /^Hidden/)).toHaveText('Hidden 2');
    await expect(sec(page).locator('.bdr-row')).toHaveCount(2);
    await expect(row(page, 1).locator('.bdr-hid')).toContainText(/^Hidden .+ · by Spec Staff$/);
    await expect(row(page, 1).getByRole('button', { name: 'Give badge' })).toBeVisible();
    await expect(row(page, 1).locator('.lt-box')).toHaveCount(0);

    // Undo unhides the last one; Unhide the other.
    await page.evaluate('doUndo()');
    await expect.poll(() => hid.length).toBe(3);
    expect(hid[2].postDataJSON()).toEqual({ hidden_at: null, hidden_by: null });
    await expect(row(page, 3)).toHaveCount(0);
    await row(page, 1).getByRole('button', { name: 'Unhide' }).click();
    await expect(page.locator('.toast').last()).toContainText('Senior Marshal · Lina Haddad back in the list');
    expect(hid[3].postDataJSON()).toEqual({ hidden_at: null, hidden_by: null });
    await expect(pill(page, /^Hidden/)).toHaveText('Hidden');
    await expect(rail(page).locator('.tab-badge')).toHaveAttribute('title', /Badge requests: Requests waiting: 2\b/);
  });

  test('a refused Hide puts the request back; a database without the columns reads the requests and Hide says so', async ({ page }) => {
    await staff(page);
    await page.route(/\/rest\/v1\/badge_requests\?id=eq\.2/, (r) => r.request().method() === 'PATCH'
      ? r.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ code: '42501', message: 'permission denied' }) })
      : r.fallback());
    await row(page, 2).getByRole('button', { name: 'Hide', exact: true }).click();
    await expect(row(page, 2)).toBeVisible();
    await expect(pill(page, /^Hidden/)).toHaveText('Hidden');
    await expect(rail(page).locator('.tab-badge')).toHaveAttribute('title', /Badge requests: Requests waiting: 2\b/);

    // A database from before 20261114120000: the read naming the columns is refused, the plain one answers.
    await page.route(/\/rest\/v1\/badge_requests\?select=id%2C/, (r) => /hidden_at/.test(decodeURIComponent(r.request().url()))
      ? r.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ code: '42703', message: 'column badge_requests.hidden_at does not exist' }) })
      : r.fallback());
    await page.evaluate('_bdrLoad(true)');
    await page.waitForFunction('S._bdrNoHide===true');
    await expect(sec(page).locator('.bdr-row')).toHaveCount(2);
    const hid = calls(page, /\/rest\/v1\/badge_requests$/);
    await row(page, 1).getByRole('button', { name: 'Hide', exact: true }).click();
    await expect(page.locator('.toast').last()).toContainText('Waiting for the database update');
    expect(hid).toHaveLength(0);
    await expect(row(page, 1)).toBeVisible();
  });

  test('without the table the section says so and the rail carries no number', async ({ page }) => {
    await staff(page, {}, true);
    await page.waitForFunction('S._bdrGone===true');
    await expect(sec(page).locator('.empty-state')).toHaveText('Badge requests are not set up on the database yet.');
    await expect(rail(page).locator('.tab-badge')).toHaveCount(0);
  });
});
