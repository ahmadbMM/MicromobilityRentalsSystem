import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// The owner, 2026-10-03: a rider changes their password whenever they like from Account
// (customer_change_password), and sees their own desk purchases there (customer_purchases) -
// customers cannot read cashier_sales, so the block used to show on a staff device only.
const head = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };

// stubSupabase answers every rpc, so a spec's own route for one is added after it (the newest route wins).
async function account(page: Page, fx: Fixtures = {}, cust: Record<string, unknown> = {}, routes?: () => Promise<unknown>) {
  await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [], ...fx });
  if (routes) await routes();
  await loginCustomer(page, cust);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setCustTab('account')`);
}

test.describe('@customer:account change password', () => {
  test('checks the boxes, says each refusal, keeps this device signed in with the new token', async ({ page }) => {
    const sent: Record<string, unknown>[] = [];
    // A wrong current password is answered, not raised (20261004100000); the others still raise.
    // WEAK_PASSWORD first: a database without 20261111130000 still asks an upper-case letter and a digit.
    const answers = ['WEAK_PASSWORD', 'ok:BAD_PASSWORD', 'SAME_PASSWORD', 'LOCKED', 'tok:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'];
    await account(page, {}, {}, () => page.route(/\/rest\/v1\/rpc\/customer_change_password/, async (route) => {
      sent.push(route.request().postDataJSON());
      const a = answers.shift()!;
      if (a.startsWith('ok:') || a.startsWith('tok:')) return route.fulfill({ status: 200, headers: head, body: JSON.stringify(a.slice(a.indexOf(':') + 1)) });
      return route.fulfill({ status: 400, headers: head, body: JSON.stringify({ code: 'P0001', message: a, details: null, hint: null }) });
    }));
    await page.locator('#acc-pwd-btn').click();
    const dlg = page.locator('#acc-pwd-modal [role="dialog"]');
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText('Change your password');
    await expect(dlg).toContainText('At least 8 characters');
    await expect(page.locator('#ap-new2')).toHaveCount(0); // one box with show/hide, not a second to type it again (2026-11-11)
    await expect(dlg).not.toContainText('Google or Apple'); // a password account: the current one is asked for

    const err = page.locator('#ap-err');
    const save = page.locator('#ap-save');
    await save.click();
    await expect(err).toHaveText('Enter your current password.');
    await page.fill('#ap-cur', 'Oldpass1');
    await page.fill('#ap-new', 'short');
    await save.click();
    await expect(err).toHaveText('Use at least 8 characters.');
    await page.fill('#ap-new', 'Qwerty123');
    await save.click();
    await expect(err).toHaveText('This password is too easy to guess. Choose another.');
    expect(sent).toHaveLength(0); // nothing reached the server yet
    await page.fill('#ap-new', 'corniche ride');
    await save.click();
    await expect(err).toHaveText('Use at least 8 characters, with an upper-case letter and a number.');
    expect(sent).toHaveLength(1);

    // Show and hide.
    const eye = page.locator('#acc-pwd-modal .pw-eye').nth(1);
    await eye.click();
    await expect(page.locator('#ap-new')).toHaveAttribute('type', 'text');
    await expect(eye).toHaveAttribute('aria-label', 'Hide password');
    await eye.click();
    await expect(page.locator('#ap-new')).toHaveAttribute('type', 'password');

    await page.fill('#ap-new', 'Newpass12');
    await save.click();
    await expect(err).toHaveText('That is not your current password.');
    await save.click();
    await expect(err).toHaveText('Choose a password different from your current one.');
    await save.click();
    await expect(err).toHaveText('Too many wrong tries. Try again in 15 minutes.');
    await save.click();
    await expect(dlg).toContainText('any other phone or computer signed in to your account has been signed out');
    expect(sent[4]).toMatchObject({ p_id: 'c1', p_token: 'tok-spec', p_current: 'Oldpass1', p_new: 'Newpass12' });
    expect(await page.evaluate(`(S.loggedIn||{}).session_token`)).toBe('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    expect(await page.evaluate(`JSON.parse(localStorage.getItem('cq_session')).session_token`)).toBe('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    await dlg.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('#acc-pwd-modal [role="dialog"]')).toHaveCount(0);
  });

  test('a Google or Apple account may leave the current password empty to set one', async ({ page }) => {
    const sent: Record<string, unknown>[] = [];
    await account(page, { 'rpc:customer_about': [{ profession: null, workplace: null, heard_from: null, sign_in: 'google' }] }, { sign_in: 'google' },
      () => page.route(/\/rest\/v1\/rpc\/customer_change_password/, async (route) => {
        sent.push(route.request().postDataJSON());
        return route.fulfill({ status: 200, headers: head, body: JSON.stringify('bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb') });
      }));
    await page.locator('#acc-pwd-btn').click();
    const dlg = page.locator('#acc-pwd-modal [role="dialog"]');
    await expect(dlg).toContainText('Leave the current password empty');
    await page.fill('#ap-new', 'Newpass12');
    await page.locator('#ap-save').click();
    await expect(dlg).toContainText('Your password is changed.');
    expect(sent[0]).toMatchObject({ p_current: '', p_new: 'Newpass12' });
    await page.keyboard.press('Escape');
    await expect(page.locator('#acc-pwd-modal [role="dialog"]')).toHaveCount(0);
  });
});

// Full review 2026-12-22, security-posture-2: every device signed in to an account holds the same token, and a log out on
// one left it good on the rest for ever. customer_sign_out_all (20261222210000) changes it and hands the new one back.
test.describe('@customer:account log out of all devices', () => {
  const NEW = 'c'.repeat(48), CODE = 'd'.repeat(48);
  const ok = (body: unknown) => ({ status: 200, headers: head, body: JSON.stringify(body) });
  const tokens = (page: Page) => page.evaluate(`[(S.loggedIn||{}).session_token,...[localStorage,sessionStorage].map(s=>(JSON.parse(s.getItem('cq_session')||'null')||{}).session_token||'')]`);
  const ask = async (page: Page) => {
    await page.locator('#acc-outall-btn').click();
    const dlg = page.locator('#confirm-modal .confirm-box');
    await expect(dlg).toContainText('Log out of all devices');
    await dlg.locator('.btn-red').click();
  };

  test('asks once, and this device goes on with the new token: on the page, in its storage and in its other tab', async ({ page, context }) => {
    const sent: Record<string, unknown>[] = [];
    await account(page, {}, {}, async () => {
      await page.route(/\/rpc\/customer_handoff_create/, (r) => r.fulfill(ok(CODE)));
      await page.route(/\/rpc\/customer_sign_out_all/, (r) => { sent.push(r.request().postDataJSON()); return r.fulfill(ok({ ok: true, session_token: NEW })); });
    });
    // the same app in a second tab, on the token of before
    const tab = await context.newPage();
    await stubSupabase(tab, { sessions: [], bikes: [], queue_entries: [], 'rpc:customer_token_ok': true });
    await tab.goto('/');
    await waitForSb(tab);
    await tab.evaluate(`S.loggedIn=S.loggedIn||getSession()`);

    await page.locator('#acc-outall-btn').click();
    await page.locator('#confirm-modal .btn-secondary').click(); // Cancel changes nothing
    await expect(page.locator('#confirm-modal .confirm-box')).toHaveCount(0);
    expect(sent).toHaveLength(0);
    await ask(page);
    await expect(page.locator('#acc-v-outall')).toHaveText('Done');
    expect(sent).toEqual([{ p_id: 'c1', p_token: 'tok-spec' }]);
    expect(await tokens(page)).toEqual([NEW, NEW, '']);
    await expect(page.locator('#toast-container .toast')).toHaveCount(0);
    // the other tab takes it from the storage, and a refusal of the old token there does not sign the device out
    await expect.poll(() => tab.evaluate(`S.loggedIn&&S.loggedIn.session_token`)).toBe(NEW);
    expect(await tab.evaluate(`_gateSignedOut('tok-spec')`)).toBe(false);
    expect(await page.evaluate(`JSON.parse(localStorage.getItem('cq_session')).session_token`)).toBe(NEW);
  });

  test('an answer lost on the way: the one-time code brings the new token, and a check meanwhile does not end the session', async ({ page }) => {
    let good = 'tok-spec'; // the token the database holds
    await account(page, {}, {}, async () => {
      await page.route(/\/rpc\/customer_handoff_create/, (r) => r.fulfill(ok(CODE)));
      await page.route(/\/rpc\/customer_sign_out_all/, (r) => { good = NEW; return r.abort('connectionreset'); });
      await page.route(/\/rpc\/customer_token_ok/, (r) => r.fulfill(ok((r.request().postDataJSON() as { p_token: string }).p_token === good)));
      await page.route(/\/rpc\/customer_handoff_redeem/, (r) => {
        expect(r.request().postDataJSON()).toEqual({ p_code: CODE });
        return r.fulfill(ok([{ id: 'c1', name: 'Spec Rider', session_token: NEW }]));
      });
    });
    await page.evaluate(`S.loggedIn=S.loggedIn||getSession()`);
    await ask(page);
    await expect.poll(() => good).toBe(NEW);
    expect(await page.evaluate('S._soaBusy')).toBe(true);
    await page.evaluate(`_custSessionCheck(true)`); // the app came back to the screen in between: the old token is dead by now
    await expect.poll(() => tokens(page)).toEqual([NEW, NEW, '']);
    await expect(page.locator('#acc-v-outall')).toHaveText('Done');
  });

  test('no connection for the code: nothing is changed and it says so; a sign-in already dead ends as any does', async ({ page }) => {
    let all = 0, up = false;
    await account(page, {}, {}, async () => {
      await page.route(/\/rpc\/customer_handoff_create/, (r) => up ? r.fulfill(ok(null)) : r.abort('internetdisconnected'));
      await page.route(/\/rpc\/customer_sign_out_all/, (r) => { all++; return r.fulfill(ok({ ok: false, error: 'signin' })); });
    });
    await ask(page);
    await expect(page.locator('#err-note')).toBeVisible();
    expect(all).toBe(0);
    expect(await page.evaluate(`getSession().session_token`)).toBe('tok-spec');
    await expect(page.locator('#acc-outall-btn')).toBeEnabled();
    up = true;
    await ask(page);
    await expect.poll(() => page.evaluate(`getSession()`)).toBeNull();
    expect(all).toBe(1);
    await expect(page.locator('.toast', { hasText: 'signed out' })).toBeVisible();
  });

  test('Change password sent with the old token keeps the new sign-in and says to try again', async ({ page }) => {
    await account(page, {}, {}, () => page.route(/\/rpc\/customer_change_password/, async (r) => {
      if ((r.request().postDataJSON() as { p_token: string }).p_token === 'tok-spec') await page.evaluate(`S.loggedIn={...getSession(),session_token:'${NEW}'};setSession(S.loggedIn)`);
      return r.fulfill({ status: 400, headers: head, body: JSON.stringify({ code: 'P0001', message: 'BAD_TOKEN', details: null, hint: null }) });
    }));
    await page.locator('#acc-pwd-btn').click();
    await expect(page.locator('#ap-cur')).toBeFocused(); // the dialog's own focus comes a moment later
    await page.fill('#ap-cur', 'Oldpass1');
    await page.fill('#ap-new', 'Newpass12');
    await expect(page.locator('#ap-new')).toHaveValue('Newpass12');
    await page.locator('#ap-save').click();
    await expect(page.locator('#ap-err')).toHaveText('Something went wrong on our side. Try again in a minute.');
    expect(await tokens(page)).toEqual([NEW, NEW, '']);
    await page.locator('#ap-save').click(); // the token this device holds is refused: the sign-in ends, as before
    await expect.poll(() => page.evaluate(`getSession()`)).toBeNull();
  });

  // my_bookings answers an old token with an empty list, not an error, and My Bookings then said "Nothing booked yet."
  // until something else read again (full review 2026-12-25).
  test.describe('My Bookings', () => {
    const NIGHT = '2099-03-01';
    const night = { id: NIGHT, session_date: NIGHT, day: 'Sunday', status: 'open', capacity: 12, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":12}' };
    const mine = { id: 'b1', session_id: NIGHT, session_day: 'Sunday', session_date: NIGHT, queue_num: 1, name: 'Spec Rider', phone: '0500000001', customer_id: 'c1', type_preference: 'Road', height: 175, status: 'waiting', paid: false, price: 75, registered_at: '2099-01-01T10:00:00Z' };
    const w = { good: '', asked: [] as string[], hold: null as Promise<void> | null }; // the token the database holds, and those my_bookings came with
    const bookings = async (page: Page, routes?: () => Promise<unknown>) => {
      w.good = 'tok-spec'; w.asked = []; w.hold = null;
      await account(page, { sessions: [night], 'rpc:list_sessions': [night] }, {}, async () => {
        await page.addInitScript(() => localStorage.setItem('cq_secure_auth', '1')); // as on the live site: the rider's own rows come from my_bookings
        await page.route(/\/rpc\/my_bookings/, async (r) => {
          const tok = (r.request().postDataJSON() as { p_token: string }).p_token;
          w.asked.push(tok);
          if (w.hold) await w.hold;
          return r.fulfill(ok(tok === w.good ? [mine] : []));
        });
        if (routes) await routes();
      });
      await expect.poll(() => rows(page)).toBe(1);
    };
    const rows = (page: Page) => page.evaluate(`(S.queue||[]).filter(e=>e.customerId==='c1').length`);
    const tickets = (page: Page) => page.locator('#tab-myrides .ticket-card');

    test('Log out of all devices: the tickets stay while it is on its way, and are read again with the new token', async ({ page }) => {
      let done: () => void = () => {};
      const answer = new Promise<void>((go) => { done = go; });
      await bookings(page, async () => {
        await page.route(/\/rpc\/customer_handoff_create/, (r) => r.fulfill(ok(CODE)));
        await page.route(/\/rpc\/customer_sign_out_all/, async (r) => { w.good = NEW; await answer; return r.fulfill(ok({ ok: true, session_token: NEW })); });
      });
      await ask(page);
      await expect.poll(() => w.good).toBe(NEW);
      await page.evaluate(`loadDataLight()`); // a live update meanwhile: the old token no longer finds the rider's rows
      await page.evaluate(`setCustTab('myrides')`);
      await expect(tickets(page)).toHaveCount(1);
      expect(w.asked).not.toContain(NEW);
      done();
      await expect.poll(() => w.asked).toContain(NEW);
      expect(await rows(page)).toBe(1);
      await expect(tickets(page)).toHaveCount(1);
    });

    const TOK = 'e'.repeat(48);
    // The new token is in this device's storage, as another tab of the app leaves it there.
    const store = `localStorage.setItem('cq_session',JSON.stringify({...getSession(),session_token:'${TOK}'}))`;
    // The first three hand this page a new token after a read with the old one came back empty.
    const empty = async (page: Page) => { w.good = TOK; await page.evaluate(`loadDataLight()`); await expect.poll(() => rows(page)).toBe(0); await page.evaluate(`renderMyRides()`); };
    const ways: [string, RegExp | null, (page: Page) => Promise<unknown>][] = [
      ['a changed password', /\/rpc\/customer_change_password/, async (page) => { await page.evaluate(`_accPwdOpen()`); await page.fill('#ap-cur', 'Oldpass1'); await page.fill('#ap-new', 'Newpass12'); await page.locator('#ap-save').click(); }],
      ['a password that had to be changed', /\/rpc\/customer_set_own_password/, async (page) => { await page.evaluate(`_pwdMustShow()`); await page.fill('#pm-new', 'Newpass12'); await page.locator('#pm-save').click(); }],
      ['a new token from another tab', null, async (page) => { await empty(page); await page.evaluate(store); await page.evaluate(`window.dispatchEvent(new StorageEvent('storage',{key:'cq_session',newValue:localStorage.getItem('cq_session')}))`); }],
      ['a read still out when another tab changed it', null, async (page) => {
        let go: () => void = () => {};
        w.hold = new Promise<void>((k) => { go = k; });
        const n = w.asked.length;
        await page.evaluate(`void loadDataLight()`);
        await expect.poll(() => w.asked.length).toBe(n + 1);
        w.good = TOK; await page.evaluate(store); w.hold = null; go();
      }],
      ['a full read still out when another tab changed it', null, async (page) => {
        let go: () => void = () => {};
        w.hold = new Promise<void>((k) => { go = k; });
        const n = w.asked.length;
        await page.evaluate(`void loadData(false)`);
        await expect.poll(() => w.asked.length).toBe(n + 1);
        w.good = TOK; await page.evaluate(store); w.hold = null; go();
      }],
    ];
    for (const [name, rpc, change] of ways) {
      test(`${name}: the tickets are there`, async ({ page }) => {
        await bookings(page, async () => { if (rpc) await page.route(rpc, async (r) => { await empty(page); return r.fulfill(ok(TOK)); }); });
        await page.evaluate(`setCustTab('myrides')`);
        await expect(tickets(page)).toHaveCount(1);
        await change(page);
        await expect.poll(() => w.asked.at(-1)).toBe(TOK); // read again with the new one
        await expect(tickets(page)).toHaveCount(1);
      });
    }
  });

  // The label could neither wrap nor shrink, so in Spanish and French the word was given no room on a phone.
  for (const [lang, word] of [['es', 'Hecho'], ['fr', 'Terminé']] as const) {
    test(`the row says Done whole on a small phone (${lang})`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await account(page, {}, {}, async () => {
        await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
        await page.route(/\/rpc\/customer_handoff_create/, (r) => r.fulfill(ok(CODE)));
        await page.route(/\/rpc\/customer_sign_out_all/, (r) => r.fulfill(ok({ ok: true, session_token: NEW })));
      });
      await page.locator('#acc-outall-btn').click();
      await page.locator('#confirm-modal .confirm-box .btn-red').click();
      await expect(page.locator('#acc-v-outall')).toHaveText(word);
      const cut = await page.locator('#acc-outall-btn').evaluate((el) => [...el.querySelectorAll('.acc-row-t,.acc-row-v')].map((x) => x.clientWidth > 0 && x.scrollWidth <= x.clientWidth));
      expect(cut).toEqual([true, true]);
    });
  }

  test('a database without it: the row goes, the sign-in stays', async ({ page }) => {
    await account(page, { 'rpc:customer_sign_out_all': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.customer_sign_out_all' } } });
    await ask(page);
    await expect(page.locator('#acc-outall-btn')).toHaveCount(0);
    expect(await page.evaluate(`getSession().session_token`)).toBe('tok-spec');
  });

  test('a full storage does not keep the old token', async ({ page }) => {
    await account(page);
    const got = await page.evaluate(`(()=>{
      const real=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k==='cq_session'&&this.getItem(k)!==null)throw new DOMException('full','QuotaExceededError');return real.call(this,k,v);};
      S.loggedIn={...getSession(),session_token:'${NEW}'};setSession(S.loggedIn);
      Storage.prototype.setItem=real;
      return[JSON.parse(localStorage.getItem('cq_session')).session_token,getSession().session_token];})()`);
    expect(got).toEqual([NEW, NEW]);
  });
});

test.describe('@customer:account purchases', () => {
  test('lists the rider\'s own purchases from customer_purchases, voided and refunded struck out of the total', async ({ page }) => {
    const asked: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.url().includes('/rpc/customer_purchases')) asked.push(r.postDataJSON()); });
    await account(page, {
      'rpc:customer_purchases': [
        { id: 's1', at: '2026-10-02T18:00:00Z', name: 'Water', category: 'drinks', qty: 2, price: 5, pay: 'paid', receipt_id: 'r1', session_date: '2026-10-02', session_title: 'Saturday Social Ride', voided: false, refunded: false },
        { id: 's2', at: '2026-10-01T18:00:00Z', name: 'Gel', category: 'food', qty: 1, price: 12, pay: 'pending', receipt_id: 'r2', session_date: null, session_title: null, voided: false, refunded: false },
        { id: 's3', at: '2026-09-30T18:00:00Z', name: 'Gloves', category: 'gear', qty: 1, price: 60, pay: 'paid', receipt_id: 'r3', session_date: null, session_title: null, voided: true, refunded: false },
        { id: 's4', at: '2026-09-29T18:00:00Z', name: 'Cap', category: 'gear', qty: 1, price: 40, pay: 'refunded', receipt_id: 'r4', session_date: null, session_title: null, voided: false, refunded: true },
      ],
    });
    const box = page.locator('#acc-purch');
    await expect(box).toContainText('Purchases');
    const rows = box.locator('.cu-purch-row');
    await expect(rows).toHaveCount(4);
    await expect(rows.nth(0)).toContainText('Water');
    await expect(rows.nth(0)).toContainText('×2');
    await expect(rows.nth(0)).toContainText('Saturday Social Ride');
    await expect(rows.nth(0)).toContainText('Paid');
    await expect(rows.nth(1)).toContainText('Pending');
    await expect(rows.nth(2)).toHaveClass(/\boff\b/);
    await expect(rows.nth(2)).toContainText('Voided');
    await expect(rows.nth(3)).toHaveClass(/\boff\b/);
    await expect(rows.nth(3)).toContainText('Refunded');
    await expect(box.locator('.form-title bdi')).toContainText('22'); // 2 x 5 + 12; the voided and refunded lines are out
    expect(asked[0]).toMatchObject({ p_id: 'c1', p_token: 'tok-spec' });
  });

  test('something taken from a merch release reads To pay while it is owed, with the total to pay', async ({ page }) => {
    const row = (id: string, name: string, price: number, o = {}) => ({ id, at: '2026-10-02T18:00:00Z', name, category: 'merch', qty: 1, price, pay: null, receipt_id: null, session_date: null, session_title: 'Winter jersey', voided: false, refunded: false, ...o });
    await account(page, { 'rpc:customer_purchases': [row('mrl1', 'Jersey', 150, { pay: 'pending', due: true }), row('mrl2', 'Cap', 60)] });
    const box = page.locator('#acc-purch');
    await expect(box.locator('.cu-purch-due')).toContainText('To pay');
    await expect(box.locator('.cu-purch-due')).toContainText('150');
    await expect(box.locator('.cu-purch-row').nth(0)).toContainText('To pay');
    await expect(box.locator('.cu-purch-row').nth(1).locator('.cu-purch-pay')).toHaveCount(0); // no mark: nothing said
  });

  test('says so when there are none', async ({ page }) => {
    await account(page, { 'rpc:customer_purchases': [] });
    await expect(page.locator('#acc-purch')).toContainText('No purchases yet.');
    await expect(page.locator('#acc-purch .cu-purch-row')).toHaveCount(0);
  });
});
