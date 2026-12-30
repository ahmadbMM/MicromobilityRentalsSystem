import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// Friends (the user, 31 Dec 2026): two accounts connect by a link or a code (Account > Friends), and either books the other.
// The rider's name to tap is the friend's, and the entry goes with friend_id, so customer_create_booking puts the place on
// the friend's own account (migration 20261231180000).

const N1 = '2026-12-29';
const night = { id: N1, session_date: N1, day: 'Tuesday', status: 'open', capacity: 100, created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":100}' };
const L1 = '62eae7f8-cda3-4ca6-892e-8c7e245639a0';
const sara = { id: L1, name: 'Sara Khalid', height: 165, type: 'Hybrid' };
const ride = { id: 'e9', name: 'Sara Khalid', session: N1, date: N1, status: 'waiting', num: 4, can: true };
const mine = (o: Record<string, unknown> = {}) => ({ ok: true, code: 'FNJR7XET', friends: [sara], rides: [], ...o });

async function boot(page: Page, fx: Record<string, unknown> = {}, path = '/') {
  await page.clock.setFixedTime(new Date('2026-12-25T12:00:00Z'));
  await stubSupabase(page, { sessions: [night], 'rpc:list_sessions': [night], queue_entries: [], 'rpc:my_bookings': [], 'rpc:customer_friends': mine(), ...fx });
  await loginCustomer(page, { height: 180, type_preference: 'Road' });
  await page.goto(path);
  await waitForSb(page);
}
const sent = (page: Page, rpc: string) => {
  const calls: { p_code?: string; p_entry?: string; p_link?: string; p_entries: { name: string; friend_id?: string }[] }[] = [];
  page.on('request', (r) => { if (r.url().endsWith(`/rpc/${rpc}`)) calls.push(JSON.parse(r.postData() || '{}')); });
  return calls;
};
const account = (page: Page) => page.evaluate(`setCustTab('account','friends')`);
const riders = (page: Page, qty = 2) => page.evaluate(`S.lastTickets=[];S.selEvent='jcc';S.selSession='${N1}';S.regQty=${qty};S.regStep=2;S._rdAt=${qty - 1};setCustTab('register')`);
const dlg = (page: Page) => page.locator('#confirm-modal');

test.describe('@customer:account friends', () => {
  test('the page shows the code, the friends and the rides booked for them', async ({ page }) => {
    await boot(page, { 'rpc:customer_friends': mine({ rides: [ride, { ...ride, id: 'e8', can: false, status: 'waitlist', num: null }] }) });
    await page.evaluate(`setCustTab('account')`);
    await page.locator('#acc-r-friends').click();
    expect(new URL(page.url()).pathname).toBe('/account/friends');
    await expect(page.locator('#pal-code')).toHaveText('FNJR7XET');
    await expect(page.locator('#pal-list li')).toContainText('Sara Khalid');
    await expect(page.locator('#pal-list li')).toContainText('165 cm');
    await expect(page.locator('#pal-rides li').first()).toContainText('#4');
    await expect(page.locator('#pal-rides li').nth(1)).toContainText('Waitlist');
    await expect(page.locator('#pal-rides button')).toHaveCount(1); // one can be cancelled
    for (const b of await page.locator('#pal-host button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test('a typed code asks with the first name, then connects', async ({ page }) => {
    await boot(page, { 'rpc:customer_friends': mine({ friends: [] }), 'rpc:customer_friend_peek': { ok: true, first: 'Omar' }, 'rpc:customer_friend_connect': { ok: true, first: 'Omar' } });
    const con = sent(page, 'customer_friend_connect'), peek = sent(page, 'customer_friend_peek');
    await account(page);
    await expect(page.locator('#pal-host')).toContainText('No friends yet');
    await page.locator('#pal-in').fill('https://experiences.micromobility.sa/?friend=ABCD2345&lang=en');
    await page.locator('#pal-host').getByRole('button', { name: 'Connect' }).click();
    await expect(dlg(page)).toContainText('Connect with Omar?');
    expect(peek[0].p_code).toBe('ABCD2345'); // the whole link pasted
    expect(con).toHaveLength(0); // nothing shared before the yes
    await dlg(page).getByRole('button', { name: 'Connect' }).click();
    await expect(page.getByText('You and Omar are connected')).toBeVisible();
    expect(con[0].p_code).toBe('ABCD2345');
    await expect(page.locator('#pal-in')).toHaveValue('');
  });

  test('a code nobody has is said under the box', async ({ page }) => {
    await boot(page, { 'rpc:customer_friend_peek': { ok: false, error: 'none' } });
    await account(page);
    await page.locator('#pal-in').fill('ZZZZ9999');
    await page.locator('#pal-host').getByRole('button', { name: 'Connect' }).click();
    await expect(page.locator('#pal-in-msg')).toHaveText('No account has this code.');
    await expect(page.locator('#pal-in')).toHaveValue('ZZZZ9999');
  });

  test('a friend\'s link opens Friends and asks once; its code leaves the address', async ({ page }) => {
    await boot(page, { 'rpc:customer_friend_peek': { ok: true, first: 'Omar' } }, '/?friend=abcd2345');
    await expect(dlg(page)).toContainText('Connect with Omar?');
    expect(page.url()).not.toContain('friend=');
    expect(await page.evaluate(`_palParked()`)).toBe('');
    expect(await page.evaluate(`_accPage()`)).toBe('friends');
  });

  test('a signed-out visitor keeps the link\'s code for after the sign-in, and a Log out drops it', async ({ page }) => {
    await stubSupabase(page, { sessions: [night] });
    await page.goto('/?friend=abcd2345');
    await waitForSb(page);
    expect(await page.evaluate(`[_palParked(),sessionStorage.getItem(_TABLINK_KEY)]`)).toEqual(['ABCD2345', 'account/friends']);
    await page.evaluate(`doLogout()`);
    expect(await page.evaluate(`_palParked()`)).toBe('');
  });

  test('Remove and Cancel ask first and send the row', async ({ page }) => {
    await boot(page, { 'rpc:customer_friends': mine({ rides: [ride] }), 'rpc:customer_friend_remove': { ok: true }, 'rpc:customer_friend_cancel': { ok: false, error: 'theirs' } });
    const rm = sent(page, 'customer_friend_remove'), off = sent(page, 'customer_friend_cancel');
    await account(page);
    await page.locator('#pal-rides button').click();
    await expect(dlg(page)).toContainText('Cancel Sara Khalid’s place?');
    await dlg(page).getByRole('button', { name: 'Cancel place' }).click();
    await expect.poll(() => off.length).toBe(1);
    expect(off[0].p_entry).toBe('e9');
    await expect(page.getByText('This place can no longer be cancelled here.')).toBeVisible();
    await page.locator('#pal-list button').click();
    await dlg(page).getByRole('button', { name: 'Remove' }).click();
    await expect.poll(() => rm.length).toBe(1);
    expect(rm[0].p_link).toBe(L1);
  });

  test('a database without the functions shows no row', async ({ page }) => {
    await boot(page, { 'rpc:customer_friends': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.customer_friends in the schema cache' } } });
    await account(page);
    await expect(page.locator('#acc-r-friends')).toBeHidden();
    await expect(page.locator('#acc-r-personal')).toBeVisible();
  });
});

test.describe('@customer:reserve booking a friend', () => {
  test('a friend is a name to tap, with their height and bike, and goes with friend_id', async ({ page }) => {
    await boot(page, { 'rpc:customer_create_booking': [{ id: 'n1', queue_num: 1, status: 'waiting', waitlist_num: null, price: 75 }, { id: 'n2', queue_num: 2, status: 'waiting', waitlist_num: null, price: 57.5 }] });
    const made = sent(page, 'customer_create_booking'), notes = sent(page, 'customer_booking_note');
    await riders(page);
    const chip = page.locator('#rd-ps-1 .rd-p').filter({ hasText: 'Sara Khalid' });
    await expect(chip.locator('svg')).toHaveCount(1);
    expect((await chip.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await chip.click();
    expect(await page.evaluate(`[S.regRiderNames[1],S.regBikeHeights[1],S.regBikeTypes[1],_palN()]`)).toEqual(['Sara Khalid', '165', 'Hybrid', 1]);
    await page.evaluate(`S.regBikeHeights[0]='180';S.regBikeTypes[0]='Road';S.waiverOk=true;S._waiverSess='${N1}';S.regStep=3;renderRegister();submitReg()`);
    await expect.poll(() => made.length).toBe(1);
    const [me, fr] = made[0].p_entries;
    expect(me.friend_id).toBeUndefined();
    expect(fr.friend_id).toBe(L1);
    expect(fr.name).toBe('Sara Khalid');
    await expect.poll(() => page.evaluate(`(S.lastTickets||[]).map(x=>x.name)`)).toEqual([expect.any(String), 'Sara Khalid']);
    expect(notes).toHaveLength(0);
  });

  test('all riders friends: no add-ons, locker, wallet or note on the review', async ({ page }) => {
    await boot(page);
    await riders(page, 1);
    await page.evaluate(`_palLoad().then(()=>{S.regRiderNames[0]='Sara Khalid';S.regBikeHeights[0]='165';S.regBikeTypes[0]='Hybrid';S.regStep=3;renderRegister();})`);
    await expect(page.locator('.cu-rv')).toContainText('Sara Khalid');
    await expect(page.locator('#reg-note-open,#reg-ad-tog,#reg-lk-tog,.cw-use-slot')).toHaveCount(0);
  });

  test('a refusal about a friend is said in words, on the riders step', async ({ page }) => {
    await boot(page, { 'rpc:customer_create_booking': { __rpcError: { status: 400, code: 'P0001', message: 'FRIEND_ON_RIDE' } } });
    await riders(page);
    await page.locator('#rd-ps-1 .rd-p').filter({ hasText: 'Sara Khalid' }).click();
    await page.evaluate(`S.regBikeHeights[0]='180';S.regBikeTypes[0]='Road';S.waiverOk=true;S._waiverSess='${N1}';S.regStep=3;renderRegister();submitReg()`);
    await expect(page.getByText('A friend you added already has a place on this session.')).toBeVisible();
    await expect.poll(() => page.evaluate('S.regStep')).toBe(2);
  });

  test('places booked for friends count in the party, and a ride that is approved takes no friend', async ({ page }) => {
    await boot(page, { 'rpc:customer_friends': mine({ rides: [ride] }) });
    await riders(page);
    await expect(page.locator('#rd-ps-1 .rd-p').first()).toBeVisible();
    expect(await page.evaluate(`_maxRiders(_sessDisp('${N1}'))`)).toBe(2); // three an account, one is Sara's
    expect(await page.evaluate(`[_palRide({id:'x',event_kind:'community',ride_kind:'saturday',needs_approval:true}),_palRide({id:'y',event_kind:'community',ride_kind:'petromin',needs_approval:false})]`)).toEqual([false, true]);
  });
});
