import { test, expect } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';
import { freshModule } from './helpers/fresh-module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';

// The user, 2026-11-29: "show if a customer is a member or not from his qr code on saturday social rides only, remove the
// old orange and green qr code from saturday social rides and change it to show green qr codes for members and keep it
// black for non members" and "even make it green on apple pass booking cards".
test.describe('@customer:ticket a Saturday ride\'s code says member or not', () => {
  const sat = `{id:'x',event_kind:'community',ride_kind:null}`;
  async function open(page: import('@playwright/test').Page, member: boolean) {
    await stubSupabase(page, { 'rpc:community_member': member });
    await loginCustomer(page, { id: 'c1' });
    await page.goto('/');
    await waitForSb(page);
  }
  const tone = (page: import('@playwright/test').Page, rows: unknown[], s: string) => page.evaluate(`_qrTone(${s},${JSON.stringify(rows)})`);

  test('a member: green, paid or owed or neither', async ({ page }) => {
    await open(page, true);
    await tone(page, [{ status: 'waiting' }], sat); // asks the members gate
    await expect.poll(() => tone(page, [{ status: 'waiting', paid: false }], sat)).toBe('member');
    expect(await tone(page, [{ status: 'active', paid: false, price: 75 }], `{id:'x',event_kind:'community',paid_ride:true}`)).toBe('member');
    expect(await tone(page, [{ status: 'active', paid: true }], sat)).toBe('member');
    expect(await page.evaluate(`_QR_INK.member`)).toBe('#077a4b');
    // only the Saturday ride: a member's other rides keep paid green and owed orange
    expect(await tone(page, [{ status: 'active', paid: false, price: 75 }], `{id:'x',event_kind:'community',ride_kind:'petromin',paid_ride:true}`)).toBe('due');
    expect(await tone(page, [{ status: 'active', paid: true, price: 75 }], 'null')).toBe('paid');
  });

  test('not a member: the usual dark ink, never orange or green', async ({ page }) => {
    await open(page, false);
    await tone(page, [{ status: 'waiting' }], sat);
    await page.waitForTimeout(300);
    expect(await tone(page, [{ status: 'active', paid: true }], sat)).toBe('');
    expect(await tone(page, [{ status: 'active', paid: false, price: 75 }], `{id:'x',event_kind:'community',paid_ride:true}`)).toBe('');
  });
});

test.describe('@wallet a member\'s Saturday pass is green', () => {
  type Fn = (ctx: { request: Request; env?: Record<string, string> }) => Promise<Response>;
  const FIX = resolve(__dirname, 'fixtures', 'wallet');
  const p12b64 = readFileSync(resolve(FIX, 'test-pass.p12')).toString('base64');
  const wwdrDer = new Uint8Array(readFileSync(resolve(FIX, 'test-ca.der')));
  const b = { id: 'abcdef123456', session_id: 's1', session_date: '2026-09-26', session_day: 'Saturday', queue_num: 7, name: 'Rider', status: 'waiting', approval: 'approved', price: 0, paid: false, type_preference: 'Hybrid' };
  const sess = (k: string | null) => ({ id: 's1', event_kind: 'community', ride_kind: k, bike_slots: JSON.stringify({ _time: '06:30 - 07:00' }), meet_url: null, needs_approval: true, hide_queue: false, paid_ride: false });
  const realFetch = globalThis.fetch;
  test.afterEach(() => { globalThis.fetch = realFetch; });

  async function pass(s: Record<string, unknown>, member: boolean | null) {
    const asked: string[] = [];
    globalThis.fetch = (async (u: string | URL | Request) => {
      const url = String(u);
      if (url.includes('/rpc/my_bookings')) return new Response(JSON.stringify([b]));
      if (url.includes('/rpc/list_sessions')) return new Response(JSON.stringify([s]));
      if (url.includes('/rpc/community_member')) { asked.push(url); return member == null ? new Response('', { status: 500 }) : new Response(JSON.stringify(member)); }
      if (url.includes('apple.com')) return new Response(wwdrDer);
      return new Response('', { status: 404 });
    }) as typeof fetch;
    const post = (await freshModule('functions/api/wallet-pass.js')).onRequestPost as Fn;
    const res = await post({
      request: new Request('https://site.test/api/wallet-pass', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: b.id }) }),
      env: { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: 'secret123', APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
    });
    expect(res.headers.get('content-type')).toBe('application/vnd.apple.pkpass');
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    return { json: JSON.parse(strFromU8(files['pass.json'])), files, asked };
  }

  test('member: the green field, white type; anyone else and no answer: the ride\'s pale mint', async () => {
    const m = await pass(sess(null), true);
    expect(m.json).toMatchObject({ backgroundColor: 'rgb(4,92,56)', foregroundColor: 'rgb(255,255,255)', labelColor: 'rgb(190,245,215)' });
    expect(m.asked.length).toBe(1);
    const n = await pass(sess(null), false);
    expect(n.json.backgroundColor).toBe('rgb(230,247,239)');
    expect(n.files['strip@2x.png'].length).not.toBe(m.files['strip@2x.png'].length); // the dawn strip stays the non-member's
    expect((await pass(sess(null), null)).json.backgroundColor).toBe('rgb(230,247,239)');
    // the Wednesday ride is not asked, and keeps its look (its own blue hour since 2026-12-30)
    const w = await pass(sess('wed'), true);
    expect(w.asked.length).toBe(0);
    expect(w.json.backgroundColor).toBe('rgb(47,77,104)');
  });
});
