import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';
import { viewerFrame } from './helpers/reports';

// The birthday cake (the user, 2026-12-18: "add a new forced field for all community members, ask them for their birthday
// picture to when their birthday week comes to be printed on the community weekly saturday birthday cake and add a choice
// to select just put my name instead of putting an image and save all images in the birthday section and add a print
// birthday week names and add all images for names in the weekly report in one file and individually as pdf and jpeg";
// migration 20261218190000). The server asks it of a Community member with no answer (_customer_asks 'cake'); the app
// saves it with customer_set_cake. Staff see each member's answer in Birthdays, and Print a week gives the week's
// pictures and names in one sheet and one by one, as PDF and JPEG. Every person here is made up.

const S1 = '2099-01-01';
const sessions = [{ id: S1, session_date: S1, day: 'Sunday', status: 'open', capacity: 20, created_at: 1, event_kind: 'jcc' }];
const PIC = 'https://qpffkzmsfyilicwcsszz.supabase.co/storage/v1/object/public/photos/p/ckspec.jpg';
// an 8 x 8 JPEG
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAASABIAAD/4QBMRXhpZgAATU0AKgAAAAgAAYdpAAQAAAABAAAAGgAAAAAAA6ABAAMAAAABAAEAAKACAAQAAAABAAAACKADAAQAAAABAAAACAAAAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgACAAIAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQAAf/aAAwDAQACEQMRAD8A5+iiig/uQ//Z', 'base64');

function rpcBodies(page: Page, fn: string) {
  const out: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && new RegExp(`/rpc/${fn}(\\?|$)`).test(r.url())) out.push(r.postDataJSON()); });
  return out;
}
// Uploads to the photos bucket answer as Storage does; the picture itself is served from the same address.
async function storage(page: Page) {
  const ups: string[] = [];
  await page.route(/\/storage\/v1\/object\/photos\//, async (route) => {
    ups.push(new URL(route.request().url()).pathname);
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ Key: 'photos/p/x.jpg' }) });
  });
  await page.route(/\/storage\/v1\/object\/public\/photos\//, (route) => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'image/jpeg' }, body: JPEG }));
  return ups;
}

test.describe('@customer:fix the birthday cake for a Community member', () => {
  async function open(page: Page, fields: string[] = ['cake']) {
    await stubSupabase(page, {
      sessions, queue_entries: [], 'rpc:my_bookings': [],
      'rpc:customer_profile': [{ id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', socials: null }],
      'rpc:customer_fix_fields': fields,
      'rpc:customer_fix_save': [],
      'rpc:customer_cake': [{ choice: null, pic: null, asked: true }],
      'rpc:customer_set_cake': true,
      'rpc:community_member': true,
    });
    const ups = await storage(page);
    const cake = rpcBodies(page, 'customer_set_cake'), fix = rpcBodies(page, 'customer_fix_save');
    // once the cake is saved the server no longer asks it
    await page.route(/\/rest\/v1\/rpc\/customer_fix_fields/, (route) => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(cake.length ? fields.filter((k) => k !== 'cake') : fields) }));
    await loginCustomer(page, { id: 'c1', phone: '0500000001', name: 'Spec Rider' });
    await page.goto('/');
    await waitForSb(page);
    return { ups, cake, fix };
  }

  test('opens on its own: the question, a picture or just the name; Just my name saves through customer_set_cake', async ({ page }) => {
    const { cake, fix } = await open(page);
    const box = page.locator('#fix-gate .fx-ck-box');
    await expect(box).toBeVisible();
    await expect(page.locator('#fx-title')).toHaveText('What goes on your birthday cake?');
    await expect(box.locator('.ck-seg .fx-opt')).toHaveText(['My picture', 'Just my name']);
    await page.keyboard.press('Escape');
    await expect(box).toBeVisible(); // no way past it but Log out
    await page.click('#fx-save');
    await expect(box.locator('.pg-msg')).toHaveText('Choose one to continue.');
    expect(cake).toHaveLength(0);
    await box.locator('.fx-opt', { hasText: 'Just my name' }).click();
    await expect(box.locator('.ck-name-prev')).toHaveText('Spec Rider');
    await page.click('#fx-save');
    await expect.poll(() => cake.length).toBe(1);
    expect(cake[0]).toMatchObject({ p_id: 'c1', p_choice: 'name', p_pic: null });
    expect(fix).toHaveLength(0); // nothing else asked: customer_fix_save is not called
    await expect(page.locator('#fix-gate .fx-box')).toHaveCount(0);
  });

  test('My picture needs a picture: it is uploaded to the photos bucket and its address saved', async ({ page }) => {
    const { ups, cake } = await open(page);
    const box = page.locator('#fix-gate .fx-ck-box');
    await box.locator('.fx-opt', { hasText: 'My picture' }).click();
    await page.click('#fx-save');
    await expect(box.locator('.pg-msg')).toHaveText('Choose a picture, or pick Just my name.');
    await box.locator('input[type=file]').setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: JPEG });
    await expect(box.locator('img.ck-pic-img')).toBeVisible();
    expect(ups).toHaveLength(1);
    expect(ups[0]).toMatch(/^\/storage\/v1\/object\/photos\/p\/ck[A-Za-z0-9]+\.jpg$/);
    await page.click('#fx-save');
    await expect.poll(() => cake.length).toBe(1);
    expect(cake[0].p_choice).toBe('pic');
    expect(String(cake[0].p_pic)).toMatch(/\/storage\/v1\/object\/public\/photos\/p\/ck[A-Za-z0-9]+\.jpg$/);
    await expect(page.locator('#fix-gate .fx-box')).toHaveCount(0);
  });

  test('with other things asked too it is one item of the check-up, saved before the rest', async ({ page }) => {
    const { cake, fix } = await open(page, ['instagram', 'cake']);
    await expect(page.locator('#fix-gate .fx-box')).toBeVisible();
    await expect(page.locator('#fix-gate .fx-ck-box')).toHaveCount(0);
    const item = page.locator('.fx-item[data-fx="cake"]');
    await page.fill('#fx-soc-instagram', 'spec.rider');
    await page.click('#fx-save');
    await expect(item).toHaveClass(/err/);
    await item.locator('.fx-opt', { hasText: 'Just my name' }).click();
    await expect(page.locator('#fx-soc-instagram')).toHaveValue('spec.rider');
    await page.click('#fx-save');
    await expect.poll(() => fix.length).toBe(1);
    expect(cake).toHaveLength(1);
    expect(fix[0].p_values).toEqual({ instagram: 'spec.rider' }); // the cake is not sent to customer_fix_save
  });
});

test.describe('@customer:account the Birthday cake page', () => {
  async function account(page: Page, answer: Record<string, unknown>) {
    await stubSupabase(page, { sessions: [], queue_entries: [], 'rpc:my_bookings': [], 'rpc:customer_set_cake': true, 'rpc:customer_cake': [answer] });
    await storage(page);
    await loginCustomer(page, { name: 'Spec Rider' });
    await page.goto('/');
    await waitForSb(page);
  }

  test('an answer reads as one line with Change, and Change saves the other choice', async ({ page }) => {
    const sent = rpcBodies(page, 'customer_set_cake');
    await account(page, { choice: 'pic', pic: PIC, asked: false });
    await page.evaluate(`setCustTab('account')`);
    await expect(page.locator('#acc-r-cake')).toBeVisible();
    await expect(page.locator('#acc-v-cake')).toHaveText('My picture');
    await page.evaluate(`setCustTab('account','cake')`);
    const card = page.locator('#acc-ck');
    await expect(card.locator('.ck-acc-img')).toHaveAttribute('src', PIC);
    await card.getByRole('button', { name: 'Change' }).click();
    await card.locator('.fx-opt', { hasText: 'Just my name' }).click();
    await page.click('#acc-ck-save');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ p_choice: 'name', p_pic: null });
    await expect(card.locator('.run-em-n')).toHaveText('Just my name');
  });

  test('an account that is not a member and never answered has no Birthday cake row', async ({ page }) => {
    await account(page, { choice: null, pic: null, asked: false });
    await page.evaluate(`setCustTab('account')`);
    await expect(page.locator('#acc-r-personal')).toBeVisible();
    await expect(page.locator('#acc-r-cake')).toBeHidden();
  });
});

test.describe('People > Birthdays: the cake', () => {
  // Wednesday 16 December 2026, noon in Riyadh: the coming Saturday is the 19th, its week Sunday 13 to Saturday 19.
  const NOW = new Date('2026-12-16T09:00:00Z');
  const customers = [
    { id: 'm1', name: 'Amal Picture', phone: '0551112222', birth_date: '1995-12-14', created_at: '2026-01-01', cake_choice: 'pic', cake_pic: PIC },
    { id: 'm2', name: 'Badr Name', phone: '0553334444', birth_date: '1990-12-18', created_at: '2026-01-02', cake_choice: 'name', cake_pic: null },
    { id: 'm3', name: 'Dana Silent', phone: '0555556666', birth_date: '2000-12-19', created_at: '2026-01-03', cake_choice: null, cake_pic: null },
    { id: 'm4', name: 'Omar Later', phone: '0557778888', birth_date: '1988-03-01', created_at: '2026-01-04', cake_choice: 'name', cake_pic: null },
  ];
  const tags = [{ id: 'tag_saturday', slug: 'saturday', name: 'Community', color: '#03ff89' }];
  const customer_tags = customers.map((c) => ({ customer_id: c.id, tag_id: 'tag_saturday', added_at: 1 }));

  async function staff(page: Page) {
    await page.clock.setFixedTime(NOW);
    await stubSupabase(page, { customers, tags, customer_tags, sessions: [], queue_entries: [], staff_options: [] });
    await storage(page);
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('community')`);
    await page.evaluate(`setCommTab('birthdays')`);
  }
  const row = (page: Page, n: string) => page.locator('#bd-list .bd-row', { hasText: n });

  test('each member shows the picture, Name, or Not answered, and the Cake filter narrows to one', async ({ page }) => {
    await staff(page);
    await expect(row(page, 'Amal Picture').locator('a.bd-ck-th img')).toHaveAttribute('src', PIC);
    await expect(row(page, 'Badr Name').locator('.bd-ck-chip')).toHaveText('Name');
    await expect(row(page, 'Dana Silent').locator('.bd-ck-no')).toHaveText('Not answered');
    expect(await page.evaluate(`(S._bdCkF='pic',S._bdShow=0,renderCommunity(),[...document.querySelectorAll('#bd-list .bd-row .bd-name')].map(e=>e.textContent))`)).toEqual(['Amal Picture']);
    expect(await page.evaluate(`(S._bdCkF='none',renderCommunity(),[...document.querySelectorAll('#bd-list .bd-row .bd-name')].map(e=>e.textContent))`)).toEqual(['Dana Silent']);
  });

  test('a picture address outside this project is not loaded (full review 2026-12-22, dbgrants-6)', async ({ page }) => {
    await staff(page);
    await expect(row(page, 'Amal Picture').locator('a.bd-ck-th img')).toBeVisible(); // the answers are read
    const other = 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co/storage/v1/object/public/photos/p/x.jpg';
    expect(await page.evaluate(`['${other}','${PIC}','javascript:1',''].map(_bdCkOurs)`)).toEqual([false, true, false, false]);
    expect(await page.evaluate(`(S._bdCk.m.get('m1').cake_pic='${other}',renderCommunity(),_bdCkOf('m1'))`)).toBeNull();
    await expect(row(page, 'Amal Picture').locator('img')).toHaveCount(0);
    await expect(row(page, 'Amal Picture').locator('.bd-ck-no')).toHaveText('Not answered');
  });

  // The user, 2026-12-31: "no instagram or email or phone number are printed with the PDF".
  test('the PDF of everyone carries the ticked contacts on a page after the cake page', async ({ page }) => {
    await staff(page);
    await page.evaluate(`S.customers=S.customers.map(c=>c.id==='m1'?{...c,phone:'0551112220',email:'amal@example.com',socials:{instagram:'amal.pic'}}:{...c,phone:null,email:null,socials:{}})`);
    await page.click('#bd-wk-btn');
    const pdf = async () => {
      const dl = page.waitForEvent('download');
      await page.locator('.bd-ck-all').getByRole('button', { name: 'PDF' }).click();
      const s = (await import('node:fs')).readFileSync((await (await dl).path())!).toString('latin1');
      await expect.poll(() => page.evaluate(`!!S._bdCkBusy`)).toBe(false);
      return { pages: (s.match(/\/Type \/Page\b/g) || []).length, urls: [...s.matchAll(/\/URI \(([^)]*)\)/g)].map((m) => m[1]!.replace(/\/$/, '')) };
    };
    expect(await pdf()).toEqual({ pages: 2, urls: ['https://wa.me/966551112220', 'mailto:amal@example.com', 'https://www.instagram.com/amal.pic'] });
    await page.locator('#bd-wk-ph').uncheck(); await page.locator('#bd-wk-ig').uncheck();
    expect((await pdf()).urls).toEqual(['mailto:amal@example.com']);
    await page.locator('#bd-wk-em').uncheck();
    expect(await pdf()).toEqual({ pages: 1, urls: [] }); // nothing ticked: the cake page alone
  });

  // The user, 2026-12-31: "allow me to delete someone's birthday cake and ask for a new one".
  test('staff delete an answer after a question: the member shows as not answered, in the list and in Print a week', async ({ page }) => {
    await staff(page);
    const sent = rpcBodies(page, 'staff_cake_reset');
    let answer = 'ok';
    await page.route(/\/rest\/v1\/rpc\/staff_cake_reset/, (route) => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }, body: JSON.stringify(answer) }));
    await expect(row(page, 'Dana Silent').locator('.bd-ck-del')).toHaveCount(0); // nothing to delete
    const ask = page.locator('#confirm-modal');
    await row(page, 'Amal Picture').locator('.bd-ck-del').click();
    await expect(ask).toContainText("Delete Amal Picture's birthday cake?");
    await ask.getByRole('button', { name: 'Cancel' }).click();
    await expect(ask).toBeHidden();
    expect(sent).toHaveLength(0);
    await row(page, 'Amal Picture').locator('.bd-ck-del').click();
    await ask.getByRole('button', { name: 'Delete and ask again' }).click();
    await expect(row(page, 'Amal Picture').locator('.bd-ck-no')).toHaveText('Not answered');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ p_customer_id: 'm1' });
    // from Print a week, which comes back after the question
    await page.click('#bd-wk-btn');
    const badr = page.locator('.bd-ck-wk .bd-ck-li', { hasText: 'Badr Name' });
    answer = 'changed'; // answered again meanwhile: nothing goes
    await badr.locator('.bd-ck-del').click();
    await ask.getByRole('button', { name: 'Delete and ask again' }).click();
    await expect.poll(() => sent.length).toBe(2);
    await expect(badr.locator('.bd-ck-del')).toBeVisible();
    answer = 'ok';
    await badr.locator('.bd-ck-del').click();
    await ask.getByRole('button', { name: 'Delete and ask again' }).click();
    await expect(badr).toContainText('Not answered: their name is used');
    await expect(badr.locator('.bd-ck-del')).toHaveCount(0);
  });

  test('Print a week lists the week with its files; the sheet carries the picture or the name', async ({ page }) => {
    await staff(page);
    await page.click('#bd-wk-btn');
    const list = page.locator('.bd-ck-wk .bd-ck-li');
    await expect(list.locator('.bd-name')).toHaveText(['Amal Picture', 'Badr Name', 'Dana Silent']);
    await expect(list.nth(1)).toContainText('Name');
    await expect(list.nth(2)).toContainText('Not answered: their name is used');
    await expect(list.nth(0).locator('button')).toHaveText(['PDF', 'JPEG', '']); // and the bin
    await expect(page.locator('.bd-ck-all button')).toHaveText(['PDF', 'JPEG']);
    // one member's picture as a JPEG
    const one = page.waitForEvent('download');
    await list.nth(0).getByRole('button', { name: 'JPEG' }).click();
    expect((await one).suggestedFilename()).toBe('birthday-cake-2026-12-19-Amal-Picture.jpg');
    // everyone on one sheet, as a PDF
    const all = page.waitForEvent('download');
    await page.locator('.bd-ck-all').getByRole('button', { name: 'PDF' }).click();
    const d = await all;
    expect(d.suggestedFilename()).toBe('birthday-cake-2026-12-19-all.pdf');
    const head = (await import('node:fs')).readFileSync((await d.path())!).subarray(0, 5).toString();
    expect(head).toBe('%PDF-');
    // the printed sheet: a Cake column with the picture, the name, or Not answered
    await page.click('#bd-wk-go');
    const sheet = await viewerFrame(page); // the report opens in the viewer inside the site
    await expect(sheet.locator('img.bd-ck-img')).toHaveAttribute('src', PIC);
    await expect(sheet.locator('.bd-ck-name')).toHaveText('Badr Name');
    await expect(sheet.locator('.bd-ck-none')).toHaveText('Not answered');
  });
});
