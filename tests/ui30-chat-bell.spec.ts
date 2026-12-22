import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Staff UI round ui30 (2026-11-30, the user: "do them all"): item 19, the bell lists the queues that were only rail numbers
// (Chat reports, Marketplace held and reports, Testimonials waiting, distance claims, Store warranty claims, "I'm here" and
// quotes used), each opening its own view under its section's right; item 27, the bell's Priority tab (owed money and no
// waiver tonight, rides running long, applications, reports) and a snooze per line; item 26, "/" quick replies in Messages'
// reply. The chat's own changes (one action and ⋯, the day line, the New messages chip, Retry, the staff clock) are in
// tests/community-chat.spec.ts and below. Invented people only; the clock is fixed on the night's evening.

const DAY = '2099-05-05';
const NOW = new Date(`${DAY}T19:00:00+03:00`);
const session = { id: 's0', day: 'Tuesday', session_date: DAY, capacity: 12, status: 'open', created_at: 1, title: 'Tuesday social', bike_slots: JSON.stringify({ _time: '20:00 - 23:00' }) };
const row = (id: string, qn: number, name: string, status: string, cid: string | null, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, session_id: 's0', session_day: 'Tuesday', session_date: DAY, queue_num: qn, name, phone: '', email: '', customer_id: cid, group_id: null,
  status, paid: true, price: 75, walk_in: false, registered_at: `${DAY}T15:00:00Z`, height: 175, size: 'L', type_preference: 'Road', waiver_version: '2026-09', ...extra,
});
const A = 'aaaa1111-0000-4000-8000-0000000000a1', B = 'bbbb2222-0000-4000-8000-0000000000b2', C = 'cccc3333-0000-4000-8000-0000000000c3';
const rows = [
  row(A, 1, 'Amal Road', 'waiting', 'cust-amal'),
  row(B, 2, 'Badr Hybrid', 'active', 'cust-badr', { paid: false, checked_in_at: `${DAY}T15:30:00Z` }),
  row(C, 3, 'Carim Road', 'waiting', null, { waiver_version: null }),
];
const customers = [
  { id: 'cust-amal', name: 'Amal Road', phone: '0500000011', email: 'amal@example.test', created_at: '2026-01-01T00:00:00Z' },
  { id: 'cust-badr', name: 'Badr Hybrid', phone: '0500000022', email: 'badr@example.test', created_at: '2026-01-01T00:00:00Z' },
];

async function boot(page: Page, extra: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { queue_entries: rows, sessions: [session], bikes: [], customers, ...extra });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`typeof _ntDesk==='function'&&S.dataLoaded&&(S.queue||[]).length===3`);
}
const kinds = (page: Page) => page.evaluate(`_ntKinds().filter(x=>x.ids.length).map(x=>x.k)`) as Promise<string[]>;

test.describe('@staff ui30 the bell, Priority and snooze, "/" quick replies', () => {
  test('the new queues are bell lines, each under its section, one line for a count', async ({ page }) => {
    await boot(page);
    await page.evaluate(`S._chsRep=[{id:24,customer_id:'cust-amal',created_at:'${DAY}T15:00:00Z',reports:2}];S._mkCounts={held:2,reports:1};
      S._tsmWait=[{id:5,customer_name:'Dana Kids',created_at:'${DAY}T14:00:00Z',status:'pending'}];S._dbdWait=[{id:9,customer_id:'cust-badr',km:42,created_at:'${DAY}T13:00:00Z'}];
      S._sto=S._sto||{};S._sto.A={cl:[{id:'cl1',no:120,name:'Eid',state:'open',created_at:'${DAY}T12:00:00Z'}],arr:[{order_id:'o1',no:121,car:'White Camry',at:'${DAY}T15:50:00Z'}]};
      S._sto.L={quotes:{rows:[{id:'q1',no:7,state:'used',order_no:122,created_at:'${DAY}T11:00:00Z'},{id:'q2',no:8,state:'open'}]}};`);
    await page.evaluate(`window.__ok=_deskTabOk;_deskTabOk=(k)=>k==='market'||k==='store'||window.__ok(k)`); // the spec's account: as one with both sections
    const k = await kinds(page);
    for (const x of ['chsrep', 'mkheld', 'mkrep', 'tsmwait', 'dbdclaim', 'stocl', 'stoarr', 'stoqt', 'owed', 'nowv']) expect(k).toContain(x);
    const txt = await page.evaluate(`Object.fromEntries(_ntKinds().filter(x=>x.ids.length).map(x=>[x.k,x.items.map(i=>i.txt)]))`) as Record<string, string[]>;
    expect(txt.chsrep).toEqual(['Chat message reported: Amal Road']);
    expect(txt.mkheld).toEqual(['Marketplace: 2 listings held', 'Marketplace: 2 listings held']); // a unit each: a rise is news, a fall is not
    expect(txt.dbdclaim).toEqual(['Badr Hybrid claims 42 km']);
    expect(txt.stoarr).toEqual(['I’m here: MM-121 · White Camry']);
    expect(txt.stoqt).toEqual(['Quote Q-7 became order MM-122']);
    expect(txt.owed[0]).toMatch(/^Badr Hybrid owes/);
    expect(txt.nowv).toEqual(['Carim Road has no waiver yet']);
    // a rise of the held count is ONE new line in the bell, and reading it reads the count
    await page.evaluate(`_ntSync();S._mkCounts={held:4,reports:1};_ntSync()`);
    expect(await page.evaluate(`_ntItems().filter(i=>i.k==='mkheld').map(i=>i.txt)`)).toEqual(['Marketplace: 4 listings held']);
    await page.evaluate(`_ntReadOne('mkheld','4')`);
    expect(await page.evaluate(`_ntItems().filter(i=>i.k==='mkheld').length`)).toBe(0);
    // section rights: an account without the Marketplace or the Store has none of their lines
    await page.evaluate(`_deskTabOk=(k)=>k!=='market'&&k!=='store'&&window.__ok(k);_ntkOut=null`);
    const k2 = await kinds(page);
    for (const x of ['mkheld', 'mkrep', 'stocl', 'stoarr', 'stoqt']) expect(k2).not.toContain(x);
    expect(k2).toContain('chsrep');
    await page.evaluate(`_deskTabOk=window.__ok`);
    // each opens its view
    await page.evaluate(`_on_goSto('claims')`);
    expect(await page.evaluate(`S.stoView`)).toBe('claims');
    await page.evaluate(`_on_goMk('reports')`);
    expect(await page.evaluate(`S._mk.view`)).toBe('reports');
    await page.evaluate(`_on_goDbd()`);
    expect(await page.evaluate(`S.staffTab+'/'+S.anView`)).toBe('analytics/distances');
    await page.evaluate(`_on_goQ('owing')`);
    expect(await page.evaluate(`S.staffTab+'/'+S.sfStatus`)).toBe('queue/owing');
  });

  test('Priority lists what needs attention whether read or not; a snooze takes a line off until its time', async ({ page }) => {
    await boot(page);
    await page.evaluate(`_ntSync();_ntOpen()`); // the backlog is known: All is empty, Priority is not
    const box = page.locator('#nt-panel .nt-box');
    await expect(box.locator('.nt-row')).toHaveCount(0);
    await box.locator('.nt-tab', { hasText: 'Priority' }).click();
    await expect(box.locator('.nt-row[data-nt="owed"]')).toHaveCount(1);
    await expect(box.locator('.nt-row[data-nt="nowv"]')).toContainText('Carim Road has no waiver yet');
    await expect(box.locator('.nt-row.new')).toHaveCount(0); // already known: not bold
    // snooze: 1 hour, until tonight (18:00 has passed at 19:00: not offered), until tomorrow
    const it = box.locator('.nt-it', { has: page.locator('.nt-row[data-nt="nowv"]') });
    await it.locator('.nt-snz').click();
    await expect(it.locator('.nt-snzm button')).toHaveText(['For 1 hour', 'Until tomorrow']);
    await it.getByRole('button', { name: 'For 1 hour' }).click();
    await expect(box.locator('.nt-row[data-nt="nowv"]')).toHaveCount(0);
    expect(await page.evaluate(`Object.keys(JSON.parse(localStorage.getItem(_ntSnzKey())||'{}'))`)).toEqual([`nowv|${C}`]);
    // an hour on, it is back
    await page.clock.setFixedTime(new Date(NOW.getTime() + 61 * 60e3));
    await page.evaluate(`_ntPaint()`);
    await expect(box.locator('.nt-row[data-nt="nowv"]')).toHaveCount(1);
    // a new booking with no waiver arrives: it is news in All, and a snoozed one does not count on the bell
    await page.evaluate(`S.queue=[...S.queue,{...S.queue.find(e=>e.name==='Carim Road'),id:'dddd4444-0000-4000-8000-0000000000d4',name:'Dana Kids',queueNum:4}];_ntSync()`);
    await box.locator('.nt-tab', { hasText: 'All' }).click();
    await expect(box.locator('.nt-row.new')).toHaveText([/Dana Kids has no waiver yet/]);
    await expect(page.locator('#nt-btn .nt-badge')).toHaveText('1');
    await box.locator('.nt-it').first().locator('.nt-snz').click();
    await box.getByRole('button', { name: 'Until tomorrow' }).click();
    await expect(page.locator('#nt-btn .nt-badge')).toHaveCount(0);
    await expect(box.locator('.nt-empty')).toBeVisible();
  });

  test('"/" in a Messages reply lists the saved messages filled for the rider; the WhatsApp sent is logged under its name', async ({ page }) => {
    const m = { id: 7, created_at: `${DAY}T09:30:00Z`, kind: 'help', topic: 'app', name: 'Amal Road', company: null, email: 'amal@example.test', phone: '0500000011',
      message: 'Is the ride on?', lang: 'en', customer_id: 'cust-amal', status: 'new', staff_notes: null, updated_at: `${DAY}T09:30:00Z`, updated_by: 'website' };
    await boot(page, { site_messages: [m] });
    await page.evaluate(`document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('a[href*="wa.me"]'))e.preventDefault();})`);
    await page.evaluate(`setStaffTab('messages')`);
    await page.waitForFunction(`typeof _smReply==='function'&&!!_smFind(7)`);
    await page.evaluate(`_smReply(7)`);
    const box = page.locator('#sm-reply-text');
    await box.evaluate((e: HTMLTextAreaElement) => { e.focus(); e.setSelectionRange(e.value.length, e.value.length); });
    await box.pressSequentially('\n/remind_2');
    const pop = page.locator('#qr-pop');
    await expect(pop).toHaveAttribute('role', 'listbox');
    await expect(pop.locator('.qr-opt').first()).toContainText('Reminder the day before');
    await expect(pop.locator('.qr-opt').first()).toContainText('Amal'); // filled: the first name
    // a message with a fill-in this box cannot give is not offered: its {word} went out as written (full review 2026-12-22, app41-2)
    expect(await page.evaluate(`(()=>{const el=document.getElementById('sm-reply-text');return[_qrList('ws_').length>0,_qrList('ws_',el).length,_qrList('ca_temp',el).length,_qrList('',el).every(([id])=>!/\\{[a-z_]+\\}/.test(_qrText(id,el)))];})()`)).toEqual([true, 0, 0, true]);
    await expect(box).toHaveAttribute('aria-activedescendant', 'qr-o0');
    await box.press('Enter');
    await expect(pop).toHaveCount(0);
    const v = await box.inputValue();
    expect(v).not.toContain('/remind');
    expect(v).toContain('Amal');
    expect(v).toContain('Jeddah Corniche Circuit is on Tuesday 5 May'); // her next ride and its day
    expect(v).not.toContain('{cancel_link}');
    expect(await page.evaluate(`S._smReply.text`)).toBe(v); // the dialog's own copy follows
    await page.locator('#confirm-modal .sm-wa').click();
    await expect.poll(() => page.evaluate(`(S.fullLog.filter(l=>l.m&&l.m.kind==='whatsapp').pop()||{}).label`)).toBe('WhatsApp: Reminder the day before · Amal Road');
    // the send marks the message Replied and redraws the dialog (_smReplied): wait for it, or the redraw takes the caret
    await expect.poll(() => page.evaluate(`_smFind(7).status`)).toBe('replied');
    // Escape closes the list and leaves the words
    await box.evaluate((e: HTMLTextAreaElement) => { e.focus(); e.setSelectionRange(e.value.length, e.value.length); });
    await box.pressSequentially(' /zzz');
    await expect(pop).toHaveCount(0); // nothing matches: no list
    for (let i = 0; i < 3; i++) await box.press('Backspace');
    await expect(pop).toBeVisible();
    await box.press('Escape');
    await expect(pop).toHaveCount(0);
    await expect(box).toHaveValue(/\/$/);
  });
});

test.describe('@staff:chat ui30 the chat page', () => {
  const at = (h: number) => new Date(NOW.getTime() - h * 36e5).toISOString();
  const chat = [
    { id: 1, customer_id: 'cust-amal', staff_user: null, body: 'Hello all', created_at: at(2), removed_at: null, removed_by: null, removed_user: null, reports: 0, checked_at: null, edited_at: null, edited_user: null, changed_at: at(2) },
    { id: 2, customer_id: 'cust-badr', staff_user: null, body: 'Rude words', created_at: at(1), removed_at: null, removed_by: null, removed_user: null, reports: 2, checked_at: null, edited_at: null, edited_user: null, changed_at: at(1) },
  ];
  test('the day line is a band of the list\'s own colour, the time is the staff clock, a failed read offers Try again, New messages is a chip', async ({ page }) => {
    let fail = true;
    await page.clock.setFixedTime(NOW);
    await stubSupabase(page, { queue_entries: [], sessions: [], bikes: [], customers, hub_chat_members: [], 'rpc:staff_people': [] });
    await page.route('**/rest/v1/hub_chat?**', (r) => fail ? r.fulfill({ status: 500, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: '{"message":"boom"}' })
      : r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(r.request().url().includes('reports=gt.0') ? [chat[1]] : [...chat].reverse()) }));
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('chat')`);
    const sec = page.locator('#tab-chat');
    await expect(sec.locator('#chs-log .es-err')).toBeVisible();
    fail = false;
    await sec.getByRole('button', { name: 'Try again' }).click();
    await expect(sec.locator('.chs-msg[data-ch]')).toHaveCount(2);
    const day = sec.locator('.chs-day').first();
    expect(await day.evaluate((e) => getComputedStyle(e).position)).toBe('sticky');
    expect(await day.evaluate((e) => getComputedStyle(e).backgroundColor === getComputedStyle(document.getElementById('chs-log')!).backgroundColor)).toBe(true);
    expect(await sec.locator('.chs-msg[data-ch="1"] .chs-at').textContent()).toBe(await page.evaluate(`_riderClock('${chat[0]!.created_at}')`));
    // one action per message: Keep on the reported one, ⋯ on both
    await expect(sec.locator('.chs-msg[data-ch="2"] .chs-acts > button:not(.rq-more)')).toHaveText(['Keep']);
    await expect(sec.locator('.chs-msg[data-ch="1"] .chs-acts > button')).toHaveCount(1);
    // New messages: a quiet chip over the list, not a primary button
    await page.evaluate(`S._chs.fresh=2;_chsNewSync()`);
    const chip = sec.locator('#chs-new');
    await expect(chip).toBeVisible();
    await expect(chip).not.toHaveClass(/btn-primary/);
    expect(await chip.evaluate((e) => getComputedStyle(e).position)).toBe('absolute');
    await chip.click();
    await expect(chip).toBeHidden();
    // the bell's reported line opens the Reported filter
    await page.evaluate(`setStaffTab('queue');_on_goChatRep()`);
    await expect(sec.locator('.chs-msg[data-ch]')).toHaveCount(1);
  });
});
