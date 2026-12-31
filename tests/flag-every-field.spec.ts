import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// Every field of an account can be flagged (the owner, 2026-10-06: "when flagging a customer make the staff be able
// to flag every single field"): besides the ten there were, the bike type, profession, company, how they heard of
// us, each social handle and the emergency contact. The rider answers each on the correction page, the optional
// ones with "I don't have one" too, and customer_fix_save takes them (20261006021500).

const S1 = '2099-01-01';
const sessions = [{ id: S1, session_date: S1, day: 'Sunday', status: 'open', capacity: 20, created_at: 1, event_kind: 'jcc' }];
// The second emergency contact too (20261007150000): the dialog offers it once the database is known to have it, and the
// stub answers the dialog's probe as a database that has (tests/second-emergency-staff.spec.ts covers one that has not).
const ALL = ['name', 'email', 'phone', 'whatsapp', 'birth_date', 'gender', 'nationality', 'country', 'city', 'height', 'photo',
  'type_preference', 'profession', 'workplace', 'heard_from', 'instagram', 'x', 'tiktok', 'linkedin', 'emergency', 'emergency2',
  'sport', 'shirt', 'cake', 'blood_type']; // the last four since 2026-12-31 (20261231190000)

test.describe('@staff:community flag every field', () => {
  test('the dialog lists every field the account holds, with what it holds, and asks for the new ones', async ({ page }) => {
    const customers = [{ id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', phone: '+966500000001', profession: 'Enginer', workplace: 'Acme',
      heard_from: 'friend', socials: { instagram: 'old.handle', x: 'oldx' }, type_preference: 'Road', created_at: '2026-01-01T00:00:00Z' }];
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers, customer_flags: [], tags: [], customer_tags: [],
      'rpc:staff_flag_customer': { id: 1, customer_id: 'c1', fields: ['profession'], status: 'pending' } });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('(S.customers||[]).length>0');
    const calls: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && /rpc\/staff_flag_customer/.test(r.url())) calls.push(JSON.parse(r.postData() || '{}')); });
    await page.evaluate(`showFlagFieldsModal('c1')`);
    const dlg = page.locator('#confirm-modal .fl-box');
    expect(await dlg.locator('.fl-row').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.flag))).toEqual(ALL);
    // each row says what the account holds
    await expect(dlg.locator('.fl-row[data-flag="profession"]')).toContainText('Enginer');
    await expect(dlg.locator('.fl-row[data-flag="workplace"]')).toContainText('Acme');
    await expect(dlg.locator('.fl-row[data-flag="instagram"]')).toContainText('@old.handle');
    await expect(dlg.locator('.fl-row[data-flag="x"]')).toContainText('@oldx');
    await expect(dlg.locator('.fl-row[data-flag="heard_from"]')).toContainText(await page.evaluate(`heardLabel('friend')`) as string);
    await expect(dlg.locator('.fl-row[data-flag="type_preference"]')).toContainText(await page.evaluate(`typeLabel('Road')`) as string);
    for (const k of ['emergency', 'instagram', 'profession']) await dlg.locator(`.fl-row[data-flag="${k}"]`).click();
    await dlg.locator('#fl-send').click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ p_customer_id: 'c1', p_fields: ['profession', 'instagram', 'emergency'] }); // in the account's order
  });

  test('the Flagged list reads a handle and an emergency contact from the history', async ({ page }) => {
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], tags: [], customer_tags: [],
      customers: [{ id: 'c1', name: 'Sara Haddad', email: 'sara@example.com', phone: '+966500000001', created_at: '2026-01-01T00:00:00Z' }],
      customer_flags: [{ id: 'f1', customer_id: 'c1', fields: ['instagram', 'emergency'], status: 'answered', flagged_at: '2026-10-05T09:00:00Z',
        answered_at: '2026-10-05T10:00:00Z', flagged_by: 'Desk', changes: {
          instagram: { before: 'old.handle', after: 'new.handle', at: '2026-10-05T10:00:00Z' },
          emergency: { before: null, after: { name: 'Nora Haddad', phone: '+966551234567', relation: 'sibling' }, at: '2026-10-05T10:00:00Z' } } }] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('(S.customers||[]).length>0');
    await page.evaluate(`setStaffTab('customers');S.communityTab='flagged';S._flagFilter='all';renderCustomers()`);
    const row = page.locator('.flg-row[data-flag-id="f1"]');
    await expect(row.locator('.flg-change[data-field="instagram"]')).toContainText('@old.handle');
    await expect(row.locator('.flg-change[data-field="instagram"]')).toContainText('@new.handle');
    await expect(row.locator('.flg-change[data-field="emergency"]')).toContainText('Nora Haddad');
    await expect(row.locator('.flg-change[data-field="emergency"]')).toContainText('Brother or sister');
  });
});

test.describe('@customer:fix the rider answers every kind of field', () => {
  async function rider(page: Page, flags: string[]) {
    await stubSupabase(page, {
      sessions, queue_entries: [], 'rpc:my_bookings': [],
      'rpc:customer_profile': [{ id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', type_preference: 'Road', socials: { instagram: 'old.handle' } }],
      'rpc:customer_about': [{ profession: 'Enginer', workplace: 'Acme', heard_from: 'friend', sign_in: 'password' }],
      'rpc:customer_emergency': [{ emergency_name: 'Ali Saleh', emergency_phone: '+966551112222', emergency_relation: 'friend' }],
      'rpc:customer_fix_fields': flags,
      'rpc:customer_fix_save': [],
    });
    await loginCustomer(page, { id: 'c1', phone: '0500000001' });
    await page.goto('/');
    await waitForSb(page);
  }
  function saves(page: Page) {
    const bodies: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (/rpc\/customer_fix_save/.test(r.url())) bodies.push(JSON.parse(r.postData() || '{}')); });
    return bodies;
  }

  test('the boxes, what the account holds, the checks, and what goes to customer_fix_save', async ({ page }) => {
    await rider(page, ['type_preference', 'profession', 'workplace', 'heard_from', 'instagram', 'emergency']);
    const sent = saves(page);
    await page.evaluate(`S.selEvent='none';selectEvent('jcc')`);
    await expect(page.locator('#fix-gate .fx-box')).toBeVisible();
    await expect(page.locator('#fix-gate .fx-item')).toHaveCount(6);
    // what the account holds, read for these fields; every box starts empty
    await expect(page.locator('.fx-item[data-fx="profession"] .fx-was')).toHaveText('On your account: Enginer');
    await expect(page.locator('.fx-item[data-fx="workplace"] .fx-was')).toHaveText('On your account: Acme');
    await expect(page.locator('.fx-item[data-fx="instagram"] .fx-was')).toContainText('@old.handle');
    await expect(page.locator('.fx-item[data-fx="emergency"] .fx-was')).toContainText('Ali Saleh');
    await expect(page.locator('.fx-item[data-fx="type_preference"] .fx-was')).toContainText(await page.evaluate(`typeLabel('Road')`) as string);
    await expect(page.locator('#fx-profession')).toHaveValue('');
    await expect(page.locator('#fx-soc-instagram')).toHaveValue('');
    // the optional ones offer "I don't have one", the others do not: not the first emergency contact, which
    // every account must have since 2026-10-07
    await expect(page.locator('#fix-gate .fx-none')).toHaveCount(3);
    await expect(page.locator('.fx-item[data-fx="emergency"] .fx-none')).toHaveCount(0);

    // nothing answered: every item says so, nothing is sent
    await page.click('#fx-save');
    await expect(page.locator('#fix-gate .fx-item.err')).toHaveCount(6);
    expect(sent).toHaveLength(0);

    await page.selectOption('#fx-type', 'Hybrid');
    await page.fill('#fx-profession', '  Civil   engineer ');
    await page.locator('.fx-item[data-fx="workplace"] .fx-none').click();
    await expect(page.locator('#fx-workplace')).toBeDisabled();
    await page.selectOption('#fx-heard', 'instagram');
    await page.fill('#fx-soc-instagram', 'https://www.instagram.com/new.handle/');
    await page.fill('#fx-em-name', 'Nora Haddad');
    await page.fill('#fx-em-phone', '0500000001'); // the rider's own number
    await page.selectOption('#fx-em-rel', 'sibling');
    await page.click('#fx-save');
    await expect(page.locator('.fx-item[data-fx="emergency"] .pg-msg')).toContainText('can’t be your own');
    expect(sent).toHaveLength(0);
    // the page moves the focus to the refused item 80 ms after the save (_fixFocusErr): typing before that, a slow
    // machine sent the number into the name box
    await expect(page.locator('#fx-em-name')).toBeFocused();
    await page.fill('#fx-em-phone', '0551234567');
    await page.click('#fx-save');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].p_values).toEqual({
      type_preference: 'Hybrid', profession: 'Civil engineer', heard_from: 'instagram', instagram: 'new.handle',
      emergency: { name: 'Nora Haddad', phone: '+966551234567', relation: 'sibling' }, none: ['workplace'],
    });
    await expect(page.locator('#fix-gate .fx-box')).toHaveCount(0);
  });

  test('a handle that is not one, and "I don\'t have one" for a handle', async ({ page }) => {
    await rider(page, ['x', 'linkedin']);
    const sent = saves(page);
    await page.evaluate(`S.selEvent='none';selectEvent('jcc')`);
    await page.fill('#fx-soc-x', 'not a handle!');
    await page.locator('.fx-item[data-fx="linkedin"] .fx-none').click();
    await page.click('#fx-save');
    await expect(page.locator('.fx-item[data-fx="x"] .pg-msg')).toContainText('Check the');
    expect(sent).toHaveLength(0);
    await page.fill('#fx-soc-x', '@good_x');
    await page.click('#fx-save');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].p_values).toEqual({ x: 'good_x', none: ['linkedin'] });
  });
});

// The user, 2026-12-31: "add more fields in ask to correct", "such as birthday cake image" (20261231190000).
test.describe('flag the birthday cake, sport, T-shirt size and blood type', () => {
  const PIC = 'https://qpffkzmsfyilicwcsszz.supabase.co/storage/v1/object/public/photos/p/ckspec.jpg';
  const GIF = Buffer.from('R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', 'base64');
  const pictures = (page: Page) => page.route(/\/storage\/v1\/object\//, (r) => r.fulfill({ status: 200, contentType: r.request().method() === 'GET' ? 'image/gif' : 'application/json',
    headers: { 'access-control-allow-origin': '*' }, body: r.request().method() === 'GET' ? GIF : '{"Key":"photos/p/x.jpg"}' }));

  test('@staff:community the dialog shows what is on file, the cake picture too, and the Flagged list its before and after', async ({ page }) => {
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], tags: [], customer_tags: [],
      customers: [{ id: 'c1', name: 'Sara Haddad', phone: '+966500000001', created_at: '2026-01-01T00:00:00Z', cake_choice: 'pic', cake_pic: PIC, shirt_size: 'M', sport_competes: false, blood_type: 'A-' }],
      customer_flags: [{ id: 'f1', customer_id: 'c1', fields: ['cake', 'sport', 'shirt', 'blood_type'], status: 'answered', flagged_at: '2026-10-05T09:00:00Z', answered_at: '2026-10-05T10:00:00Z', changes: {
        cake: { before: { choice: 'pic', pic: PIC }, after: { choice: 'name', pic: null } }, sport: { before: { competes: false }, after: { competes: true, federations: ['cycling'], other: null } },
        shirt: { before: 'M', after: 'L' }, blood_type: { before: 'A-', after: 'unknown' } } }],
      'rpc:staff_flag_customer': { id: 1, customer_id: 'c1', fields: ['cake'], status: 'pending' } });
    await pictures(page); // after the stub: the last route added answers first
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('(S.customers||[]).length>0');
    await page.evaluate(`setStaffTab('customers');S.communityTab='flagged';S._flagFilter='all';renderCustomers()`);
    const ch = (k: string) => page.locator(`.flg-row[data-flag-id="f1"] .flg-change[data-field="${k}"]`);
    await expect(ch('cake').locator('.flg-before img')).toHaveAttribute('src', PIC);
    await expect(ch('cake').locator('.flg-after')).toHaveText('Just my name');
    await expect(ch('sport').locator('.flg-after')).toContainText('Saudi Cycling Federation');
    await expect(ch('shirt')).toContainText('L');
    await expect(ch('blood_type').locator('.flg-before')).toHaveText('A\u2212');
    const calls: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.method() === 'POST' && /rpc\/staff_flag_customer/.test(r.url())) calls.push(JSON.parse(r.postData() || '{}')); });
    await page.evaluate(`showFlagFieldsModal('c1')`);
    const row = (k: string) => page.locator(`#confirm-modal .fl-row[data-flag="${k}"]`);
    await expect(row('cake').locator('img')).toHaveAttribute('src', PIC);
    expect(await row('cake').locator('img').evaluate((e: HTMLImageElement) => e.decode().then(() => [e.naturalWidth > 0, e.offsetWidth, e.offsetHeight]))).toEqual([true, 44, 44]);
    await expect(row('shirt').locator('.fl-val')).toHaveText('M');
    await expect(row('sport').locator('.fl-val')).toHaveText('No');
    await expect(row('blood_type').locator('.fl-val')).toHaveText('A\u2212');
    await row('cake').click();
    await expect(row('cake').locator('img')).toHaveCount(1); // a tick keeps the picture
    await page.click('#fl-send');
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ p_fields: ['cake'] });
  });

  async function rider(page: Page, flags: string[], cake: Record<string, unknown>) {
    await stubSupabase(page, { sessions, queue_entries: [], 'rpc:my_bookings': [], 'rpc:customer_fix_fields': flags, 'rpc:customer_fix_save': [], 'rpc:customer_set_cake': true,
      'rpc:customer_profile': [{ id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001' }],
      'rpc:customer_cake': [cake], 'rpc:customer_sport': [{ competes: false, federations: null, other: null, asked: false }],
      'rpc:customer_shirt': [{ size: 'M', asked: false }], 'rpc:customer_blood_type': 'A+' });
    await pictures(page);
    const cakes: Record<string, unknown>[] = [], fixes: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.method() !== 'POST') return; if (/rpc\/customer_set_cake/.test(r.url())) cakes.push(r.postDataJSON()); if (/rpc\/customer_fix_save/.test(r.url())) fixes.push(r.postDataJSON()); });
    // once the cake is saved the server no longer asks it
    await page.route(/\/rpc\/customer_fix_fields/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(cakes.length ? flags.filter((k) => k !== 'cake') : flags) }));
    await loginCustomer(page, { id: 'c1', phone: '0500000001' });
    await page.goto('/');
    await waitForSb(page);
    return { cakes, fixes };
  }

  test('@customer:fix a flagged cake picture says the team asked, shows it, starts empty, and takes a new one', async ({ page }) => {
    const { cakes } = await rider(page, ['cake'], { choice: 'pic', pic: PIC, asked: false });
    const item = page.locator('.fx-item[data-fx="cake"]');
    await expect(item.locator('.fx-was')).toContainText('My picture');
    await expect(page.locator('#fix-gate .fx-ck-box')).toHaveCount(0); // not the server's own question
    await expect(page.locator('#fx-sub')).toContainText('Our team asked');
    await expect(item.locator('img.ck-pic-img')).toHaveAttribute('src', PIC);
    await expect(item.locator('.fx-opt.on')).toHaveCount(0);
    await page.click('#fx-save');
    await expect(item).toHaveClass(/err/);
    expect(cakes).toHaveLength(0);
    await item.locator('.fx-opt', { hasText: 'Just my name' }).click();
    await page.click('#fx-save');
    await expect.poll(() => cakes.length).toBe(1);
    expect(cakes[0]).toMatchObject({ p_choice: 'name' });
    await expect(page.locator('#fix-gate .fx-box')).toHaveCount(0);
  });

  test('@customer:fix the same size or blood type is no answer; No and Just my name again are', async ({ page }) => {
    const { cakes, fixes } = await rider(page, ['sport', 'shirt', 'cake', 'blood_type'], { choice: 'name', pic: null, asked: false });
    const item = (k: string) => page.locator(`.fx-item[data-fx="${k}"]`);
    await expect(item('shirt').locator('.fx-was')).toHaveText('On your account: M');
    await expect(item('blood_type').locator('.fx-was')).toHaveText('On your account: A+');
    await item('sport').getByRole('button', { name: 'No', exact: true }).click();
    await item('shirt').getByRole('radio', { name: 'M', exact: true }).click();
    await item('cake').locator('.fx-opt', { hasText: 'Just my name' }).click();
    await page.selectOption('#fx-bt', 'A+');
    await page.click('#fx-save');
    await expect(page.locator('#fix-gate .fx-item.err')).toHaveCount(2);
    await expect(item('shirt')).toHaveClass(/err/);
    await expect(item('blood_type')).toHaveClass(/err/);
    expect(cakes.length + fixes.length).toBe(0);
    await item('shirt').getByRole('radio', { name: 'L', exact: true }).click();
    await page.selectOption('#fx-bt', 'unknown');
    await page.click('#fx-save');
    await expect.poll(() => fixes.length).toBe(1);
    expect(fixes[0]!.p_values).toEqual({ sport: { competes: false }, shirt: 'L', blood_type: 'unknown' });
    expect(cakes).toHaveLength(1);
    await expect(page.locator('#fix-gate .fx-box')).toHaveCount(0);
  });
});
