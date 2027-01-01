import { test, expect } from '@playwright/test';
import { freshModule } from './helpers/fresh-module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { unzipSync, strFromU8 } from 'fflate';

// Wallet passes that update themselves (2026-12-25, migration 20261228130000): Apple's web service, the empty push, the
// Google sync and the member card. The database, Apple and Google are all stubs here; nothing leaves this machine.
type Ctx = { request: Request; env: Record<string, unknown> };
type Fn = (ctx: Ctx) => Promise<Response>;
type F = { key: string; label: string; value: unknown };
const p12b64 = readFileSync(resolve(__dirname, 'fixtures', 'wallet', 'test-pass.p12')).toString('base64');
const ENV = { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: 'secret123', APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' };
const AUTH = 'ab'.repeat(32), PUSH = 'cd'.repeat(32), DEV = 'device00000001', KEY = 'e'.repeat(64);
const row = { id: 'bbbbbb000002', session_id: 's1', session_date: '2027-01-16', session_day: 'Saturday', queue_num: 7, name: 'Sara', status: 'waiting', approval: null as string | null, price: 50, type_preference: 'Road', registered_at: '2027-01-01T10:00:00Z' };
const sess = { id: 's1', title: 'Night ride', event_kind: 'rental', ride_kind: null as string | null, session_date: '2027-01-16', bike_slots: JSON.stringify({ _time: '21:00 - 23:00' }), meet_url: null, needs_approval: false, hide_queue: false, cancelled_at: null as string | null, location: null as string | null };
const realFetch = globalThis.fetch, realWarn = console.warn, realError = console.error;
test.afterEach(() => { globalThis.fetch = realFetch; console.warn = realWarn; console.error = realError; });

type Call = { url: string; method: string; body: Record<string, unknown> | null; headers: Headers };
/** A database (and Google) that answers by function name; anything not named is 404, as a database without the file. */
function world(answers: Record<string, unknown>) {
  const calls: Call[] = [];
  globalThis.fetch = (async (u: string | URL | Request, init: RequestInit = {}) => {
    const url = String(u), name = (/\/rpc\/(\w+)/.exec(url) || [])[1] || url;
    let body = null; try { body = JSON.parse(String(init.body)); } catch { /* a form */ }
    calls.push({ url, method: String(init.method || 'GET'), body, headers: new Headers(init.headers) });
    const k = Object.keys(answers).find((x) => x === name || (x.startsWith('https:') && url.startsWith(x)));
    if (!k) return new Response('', { status: 404 });
    const a = typeof answers[k] === 'function' ? (answers[k] as (b: unknown, m: string, u: string) => unknown)(body, String(init.method || 'GET'), url) : answers[k];
    return a instanceof Response ? a : new Response(JSON.stringify(a));
  }) as typeof fetch;
  return calls;
}
const load = (f: string) => freshModule(f) as unknown as Promise<{ onRequestPost: Fn; passService: Fn }>;
const post = (body: unknown, headers: Record<string, string> = {}, at = 'https://site.test/api/wallet-pass') => new Request(at, { method: 'POST', body: JSON.stringify(body), headers });
async function opened(res: Response) {
  expect(res.status).toBe(200);
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  const json = JSON.parse(strFromU8(files['pass.json']));
  const t = json.eventTicket || json.generic;
  return { json, files, f: (set: string, k: string) => (t[set] as F[]).find((x) => x.key === k) };
}
const issued = (serial: string, data?: unknown) => ({ ok: true, serial, auth: AUTH, ...(data ? { data } : {}) });

test.describe('@wallet passes that update themselves', () => {
  test('a pass on the list carries its address and secret; without the list it is made as before', async () => {
    const base = { my_bookings: [row], list_sessions: [sess] }, m = await load('functions/api/wallet-pass.js');
    const ask = (env: Record<string, unknown> = ENV) => m.onRequestPost({ request: post({ customerId: 'c1', token: 't', bookingId: row.id }), env });
    const calls = world({ ...base, wpass_issue: issued(row.id) });
    const on = await opened(await ask());
    expect(on.json).toMatchObject({ serialNumber: row.id, webServiceURL: 'https://site.test/api/passes', authenticationToken: AUTH });
    expect(calls.find((c) => c.url.includes('wpass_issue'))!.body).toMatchObject({ p_platform: 'apple', p_kind: 'booking', p_serial: row.id, p_id: 'c1', p_token: 't', p_ref: { booking: row.id } });
    for (const w of [base, { ...base, wpass_issue: { ok: false, error: 'denied' } }]) { // not applied yet, or refused
      world(w);
      const off = await opened(await ask());
      expect(off.json.webServiceURL).toBeUndefined();
      expect(off.json.authenticationToken).toBeUndefined();
      expect(off.json.serialNumber).toBe(row.id);
    }
    const quiet = world({ ...base, wpass_issue: issued(row.id) });
    expect((await opened(await ask({ ...ENV, PASS_UPDATES: 'off' }))).json.webServiceURL).toBeUndefined();
    expect(quiet.some((c) => c.url.includes('wpass_issue'))).toBe(false);
  });

  test('register, unregister and the pass itself are refused without the pass’s own secret', async () => {
    const m = await load('functions/api/wallet-pass.js');
    const at = (path: string, method: string, auth?: string, body?: unknown) => m.passService({ env: ENV, request: new Request(`https://site.test/api/passes/v1/${path}`, { method, headers: auth ? { Authorization: auth } : {}, body: body ? JSON.stringify(body) : undefined }) });
    const reg = `devices/${DEV}/registrations/pass.test/${row.id}`, get = `passes/pass.test/${row.id}`;
    // no secret, or one of another shape: the database is not even asked
    const none = world({});
    for (const a of [undefined, 'ApplePass ', 'ApplePass short', `Bearer ${AUTH}`]) {
      expect((await at(reg, 'POST', a, { pushToken: PUSH })).status).toBe(401);
      expect((await at(reg, 'DELETE', a)).status).toBe(401);
      expect((await at(get, 'GET', a)).status).toBe(401);
    }
    expect(none).toHaveLength(0);
    // a wrong one: the database says no
    world({ wpass_register: 'denied', wpass_unregister: false, wpass_open: { ok: false, error: 'denied' } });
    const wrong = `ApplePass ${'0'.repeat(64)}`;
    expect((await at(reg, 'POST', wrong, { pushToken: PUSH })).status).toBe(401);
    expect((await at(reg, 'DELETE', wrong)).status).toBe(401);
    expect((await at(get, 'GET', wrong)).status).toBe(401);
    // the right one: 201 the first time, 200 after, and serial and secret go to the database together
    const right = `ApplePass ${AUTH}`;
    const calls = world({ wpass_register: 'created', wpass_unregister: true });
    expect((await at(reg, 'POST', right, { pushToken: PUSH })).status).toBe(201);
    expect(calls[0].body).toEqual({ p_serial: row.id, p_auth: AUTH, p_device: DEV, p_push: PUSH });
    expect((await at(reg, 'DELETE', right)).status).toBe(200);
    world({ wpass_register: 'exists' });
    expect((await at(reg, 'POST', right, { pushToken: PUSH })).status).toBe(200);
    expect((await at(reg, 'POST', right, { pushToken: 'not a token' })).status).toBe(400);
    // another pass type, another method, a database that does not answer
    expect((await at(`devices/${DEV}/registrations/pass.other/${row.id}`, 'POST', right, { pushToken: PUSH })).status).toBe(404);
    expect((await at(get, 'POST', right, {})).status).toBe(405);
    console.error = () => {};
    world({});
    expect((await at(get, 'GET', right)).status).toBe(503);
  });

  test('the list of changed passes: serials and a tag, or nothing', async () => {
    const m = await load('functions/api/wallet-pass.js');
    const list = (q = '', dev = DEV) => m.passService({ env: ENV, request: new Request(`https://site.test/api/passes/v1/devices/${dev}/registrations/pass.test${q}`) });
    const calls = world({ wpass_changed: { serials: [row.id], last: '1800000000000' } });
    const r = await list('?passesUpdatedSince=1700000000000');
    expect(await r.json()).toEqual({ serialNumbers: [row.id], lastUpdated: '1800000000000' });
    expect(calls[0].body).toEqual({ p_device: DEV, p_since: '1700000000000' });
    await list('?passesUpdatedSince=junk');
    expect(calls[1].body).toEqual({ p_device: DEV, p_since: null });
    world({ wpass_changed: { serials: [], last: null } });
    expect((await list()).status).toBe(204);
    expect((await list('', '..%2F..')).status).toBe(404);
  });

  test('the latest pass: the new time on the same serial, void when the booking or session is off, 304 when nothing is new', async () => {
    const m = await load('functions/api/wallet-pass.js');
    const get = (since?: string) => m.passService({ env: ENV, request: new Request(`https://site.test/api/passes/v1/passes/pass.test/${row.id}`, { headers: { Authorization: `ApplePass ${AUTH}`, ...(since ? { 'If-Modified-Since': since } : {}) } }) });
    const say = (data: Record<string, unknown>) => world({ wpass_open: { ok: true, kind: 'booking', serial: row.id, lang: 'en', changed: 1760000000500, data: { rows: [row], sess, lockers: [], booking: row.id, member: false, blood: '', gone: false, ...data } } });
    say({ sess: { ...sess, bike_slots: JSON.stringify({ _time: '19:30 - 21:30' }) } });
    const r = await get();
    expect(r.headers.get('last-modified')).toBe(new Date(1760000000000).toUTCString());
    const p = await opened(r);
    expect(p.json).toMatchObject({ serialNumber: row.id, authenticationToken: AUTH, webServiceURL: 'https://site.test/api/passes', relevantDate: '2027-01-16T18:45:00+03:00' });
    expect(p.json.voided).toBeUndefined();
    expect(p.f('headerFields', 'time')!.value).toBe('7:30 PM');
    expect(JSON.stringify(p.json)).not.toContain('changeMessage'); // silent: the owner's decision
    expect((await get(new Date(1760000000000).toUTCString())).status).toBe(304);
    // off: void, still this pass
    for (const d of [{ rows: [{ ...row, status: 'cancelled' }] }, { rows: [] }, { sess: { ...sess, cancelled_at: '2027-01-10T10:00:00Z' } }, { gone: true }, { rows: [{ ...row, status: 'waitlist' }] }]) {
      say(d);
      const v = await opened(await get());
      expect(v.json.voided, JSON.stringify(d).slice(0, 60)).toBe(true);
      expect(v.json.serialNumber).toBe(row.id);
    }
    // the party's first seat is cancelled, the second still rides: the same pass, live, in the second's name
    say({ rows: [{ ...row, status: 'cancelled' }, { ...row, id: 'cccccc000003', queue_num: 8, name: 'Mate' }] });
    const two = await opened(await get());
    expect(two.json.voided).toBeUndefined();
    expect(two.json).toMatchObject({ serialNumber: row.id, barcodes: [{ message: 'MMC-8-cccccc' }] });
    // a session deleted, or a list taken down: the phone keeps what it has
    say({ sess: null });
    expect((await get()).status).toBe(304);
    const sat = { ...sess, event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true };
    say({ sess: sat, rows: [{ ...row, approval: 'approved' }] });
    expect((await get()).status).toBe(304);
    // no longer approved: void, and no booking number on it
    say({ sess: { ...sat, hide_queue: false }, rows: [{ ...row, approval: 'rejected' }] });
    const no = await opened(await get());
    expect(no.json.voided).toBe(true);
    expect(no.json.barcodes[0].message).toBe('MMC-bbbbbb');
  });

  test('a Petromin registration and a store order follow too', async () => {
    const m = await load('functions/api/wallet-pass.js');
    const get = (serial: string, kind: string, data: unknown) => { world({ wpass_open: { ok: true, kind, serial, lang: 'en', changed: 1760000000500, data } }); return m.passService({ env: ENV, request: new Request(`https://site.test/api/passes/v1/passes/pass.test/${serial}`, { headers: { Authorization: `ApplePass ${AUTH}` } }) }); };
    const r = { ok: true, booking_no: 'P-012', company: 'Petromin', name: 'Omar', type: 'Road', riders: [], session: { id: 's2', title: 'Petromin Wednesday Ride', start: '2027-01-20T20:00:00+03:00', end: '2027-01-20T22:00:00+03:00', collect: '19:15', place: null } };
    // moved to another night: the serial the pass was made with, not the new night's
    const p = await opened(await get('petromin-s1-P-007', 'petromin', { r }));
    expect(p.json).toMatchObject({ serialNumber: 'petromin-s1-P-007', barcodes: [{ message: 'MMP-P-012' }] });
    expect((await opened(await get('petromin-s1-P-007', 'petromin', { r: { ...r, cancelled: true } }))).json.voided).toBe(true);
    expect((await get('petromin-s1-P-007', 'petromin', { r: null })).status).toBe(304);
    const o = await opened(await get('store-1001', 'store', { no: '1001', key: 'f'.repeat(32), pass: { no: 1001, status: 'ready', live: true, ready: true, name: 'Omar', items: [] } }));
    expect(o.f('secondaryFields', 'status')!.value).toBe('Ready to collect');
    expect(o.json.serialNumber).toBe('store-1001');
  });

  test('the phone’s error log is kept short and says no serial, secret or device', async () => {
    const m = await load('functions/api/wallet-pass.js'), said: string[] = [];
    console.warn = (...a: unknown[]) => { said.push(a.join(' ')); };
    const r = await m.passService({ env: ENV, request: new Request('https://site.test/api/passes/v1/log', { method: 'POST', body: JSON.stringify({ logs: [`Get serial member-0123456789abcdef\nfailed ${AUTH}`, ...Array(20).fill('x')] }) }) });
    expect(r.status).toBe(200);
    expect(said).toHaveLength(5);
    expect(said.join()).not.toMatch(/0123456789abcdef|abababab|\n/);
  });

  test('the push: empty, one call a phone, dead phones dropped, a busy Apple tried again, and off without its settings', async () => {
    const m = await load('functions/api/wallet-pass.js');
    const pushed: { url: string; body: string; headers: Headers }[] = [];
    const say: Record<string, [number, string]> = { ['aa'.repeat(32)]: [200, ''], ['bb'.repeat(32)]: [410, 'Unregistered'], ['cc'.repeat(32)]: [429, 'TooManyRequests'] };
    const PASS_APNS = { fetch: async (u: string, i: RequestInit) => { pushed.push({ url: u, body: String(i.body), headers: new Headers(i.headers) }); const [s, reason] = say[u.split('/').pop()!]; return new Response(reason ? JSON.stringify({ reason }) : '', { status: s }); } };
    const env = { ...ENV, SUPABASE_SERVICE_KEY: 'service', PUSH_DRAIN_KEY: KEY, PASS_APNS };
    const batch = [{ serial: 'one', sig: 's1', changed: 5, devices: [{ device: 'd1', token: 'aa'.repeat(32) }, { device: 'd2', token: 'bb'.repeat(32) }] }, { serial: 'two', sig: 's2', changed: 6, devices: [{ device: 'd3', token: 'cc'.repeat(32) }] }];
    console.error = () => {};
    const calls = world({ wpass_batch: batch, wpass_done: null });
    const drain = (e: Record<string, unknown>, key = KEY) => m.onRequestPost({ request: post({ drain: true }, { 'x-drain-key': key }), env: e });
    // not set up, or not the database: nothing is read and nothing is sent
    for (const k of ['PUSH_DRAIN_KEY', 'SUPABASE_SERVICE_KEY', 'PASS_APNS']) expect((await drain({ ...env, [k]: undefined })).status, k).toBe(501);
    expect((await drain(env, 'wrong')).status).toBe(403);
    expect((await drain(env, '')).status).toBe(403);
    expect(calls).toHaveLength(0);
    expect(pushed).toHaveLength(0);
    expect(await (await drain(env)).json()).toEqual({ ok: true, sent: 1, waiting: 1 });
    expect(pushed.map((p) => p.url)).toEqual(['aa', 'bb', 'cc'].map((x) => `https://api.push.apple.com/3/device/${x.repeat(32)}`));
    expect(pushed[0].body).toBe('{}');
    expect(pushed[0].headers.get('apns-topic')).toBe('pass.test');
    expect(calls.map((c) => c.headers.get('apikey'))).toEqual(['service', 'service']);
    expect(calls[1].body).toEqual({ p_platform: 'apple', p_done: [{ serial: 'one', sig: 's1', changed: 5 }], p_back: ['two'], p_dead: [batch[0].devices[1]] });
  });

  test('the Worker that holds the certificate passes on the empty push and nothing else', async () => {
    const w = (await freshModule('scripts/wallet/apns-worker/worker.js')).default as { fetch: (r: Request, e: unknown) => Promise<Response> };
    const sent: [string, RequestInit][] = [], env = { APNS_CERT: { fetch: async (u: string, i: RequestInit) => { sent.push([u, i]); return new Response('', { status: 200 }); } } };
    for (const r of [new Request('https://api.push.apple.com/3/device/' + PUSH), new Request('https://evil.test/3/device/' + PUSH, { method: 'POST' }), new Request('https://api.push.apple.com/4/other', { method: 'POST' })]) expect((await w.fetch(r, env)).status).toBe(404);
    expect(sent).toHaveLength(0);
    expect((await w.fetch(new Request('https://api.push.apple.com/3/device/' + PUSH, { method: 'POST', body: '{"aps":{"alert":"x"}}', headers: { 'apns-topic': 'pass.test', Cookie: 'a=b' } }), env)).status).toBe(200);
    expect(sent[0][1].body).toBe('{}');
    expect(sent[0][1].headers).toEqual({ 'Content-Type': 'application/json', 'apns-topic': 'pass.test' });
  });
});

const member = { member: true, name: 'Sara Ahmed', rides: 12, title: { en: 'Captain', ar: 'قائد' }, next: { ...sess, event_kind: 'community', ride_kind: 'saturday', title: 'Saturday Social Ride', bike_slots: JSON.stringify({ _time: '06:00 - 06:30' }) } };
const SERIAL = 'member-0123456789abcdef';
test.describe('@wallet the member card', () => {
  test('Apple: name, level, title and the next ride; no totals; one code; void when it ended', async () => {
    const m = await load('functions/api/wallet-pass.js');
    const ask = async (data: unknown, lang = 'en') => { world({ wpass_issue: issued(SERIAL, data) }); return m.onRequestPost({ request: post({ member: true, customerId: 'c1', token: 't', lang }), env: ENV }); };
    const p = await opened(await ask(member));
    expect(p.json).toMatchObject({ serialNumber: SERIAL, authenticationToken: AUTH, barcodes: [{ message: 'MMM-0123456789abcdef' }] });
    expect(p.json.voided).toBeUndefined();
    expect(p.json.expirationDate).toBeUndefined();
    expect(p.f('primaryFields', 'name')!.value).toBe('Sara Ahmed');
    expect(p.f('secondaryFields', 'tier')).toMatchObject({ label: 'LEVEL', value: 'Pro' });
    expect(p.f('secondaryFields', 'title')!.value).toBe('Captain');
    expect(p.f('auxiliaryFields', 'next')).toMatchObject({ label: 'NEXT RIDE', value: 'Sat 16 Jan · 6:00 AM' });
    expect(p.f('backFields', 'app')!.value).toBe('https://site.test/');
    const said = (Object.values(p.json.generic) as F[][]).flat().map((x) => `${x.label} ${x.value}`).join(' ').replace(/0123456789abcdef/g, '');
    expect(said).not.toContain('12'); // the number of rides is nowhere
    const ar = Buffer.from(p.files['ar.lproj/pass.strings'].slice(2)).toString('utf16le');
    expect(ar).toContain('"Captain" = "قائد";');
    expect(ar).toContain('"Pro" = "الاحتراف";');
    const I = await import('../scripts/wallet/pass-i18n.js' as string);
    for (const set of ['primaryFields', 'secondaryFields', 'auxiliaryFields', 'backFields']) for (const x of p.json.generic[set] as F[]) expect(I.trKnown(x.label), x.label).toBe(true);
    const none = await opened(await ask({ ...member, title: null, next: null, rides: 0 }));
    expect(none.f('auxiliaryFields', 'next')!.value).toBe('No ride booked');
    expect(none.f('secondaryFields', 'tier')!.value).toBe('Newcomer');
    expect(none.f('secondaryFields', 'title')).toBeUndefined();
    // the community member's card says since when (20270101150000)
    const since = await opened(await ask({ ...member, card: 'member', since: '2026-09' }));
    expect(since.json).toMatchObject({ backgroundColor: 'rgb(4,92,56)', description: 'MicroMobility member card' });
    expect(since.f('primaryFields', 'name')!.label).toBe('COMMUNITY MEMBER');
    expect(since.f('auxiliaryFields', 'since')).toMatchObject({ label: 'MEMBER SINCE', value: 'Sep 2026' });
    for (const set of ['primaryFields', 'auxiliaryFields']) for (const y of since.json.generic[set] as F[]) expect(I.trKnown(y.label), y.label).toBe(true);
    // an account that is gone, or a database without the file: no card
    expect((await ask({ member: false })).status).toBe(409);
    world({});
    expect((await m.onRequestPost({ request: post({ member: true, customerId: 'c1', token: 't' }), env: ENV })).status).toBe(409);
    // on the phone already, and replaced or its account closed
    world({ wpass_open: { ok: true, kind: 'member', serial: SERIAL, lang: 'en', changed: 1760000000500, data: { member: false } } });
    const v = await opened(await m.passService({ env: ENV, request: new Request(`https://site.test/api/passes/v1/passes/pass.test/${SERIAL}`, { headers: { Authorization: `ApplePass ${AUTH}` } }) }));
    expect(v.json.voided).toBe(true);
    expect(v.f('auxiliaryFields', 'next')).toBeUndefined();
  });

  const pem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
  const G = { GOOGLE_WALLET_ISSUER_ID: '338', GOOGLE_WALLET_SA_EMAIL: 'sa@x.test', GOOGLE_WALLET_SA_KEY_PEM: pem, SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_KEY: 'service', PUSH_DRAIN_KEY: KEY };
  const google = { 'https://oauth2.googleapis.com/token': { access_token: 'at', expires_in: 3600 } };
  test('Google: the same card, and a save link', async () => {
    const m = await load('functions/api/google-wallet.js');
    const calls = world({ ...google, wpass_issue: issued(SERIAL, member), 'https://walletobjects.googleapis.com/': (_b: unknown, method: string) => new Response('{}', { status: method === 'PUT' ? 404 : 200 }) });
    const r = await (await m.onRequestPost({ request: post({ member: true, customerId: 'c1', token: 't', lang: 'ar' }), env: G })).json();
    const jwt = JSON.parse(Buffer.from(r.url.split('/').pop().split('.')[1], 'base64url').toString());
    expect(jwt.payload).toEqual({ genericObjects: [{ id: `338.mm_${SERIAL}` }] });
    const obj = calls.find((c) => c.url.endsWith('/genericObject') && c.method === 'POST')!.body as { state: string; barcode: { value: string }; textModulesData: { id: string; body: string }[] };
    expect(obj).toMatchObject({ state: 'ACTIVE', barcode: { value: 'MMM-0123456789abcdef' } });
    expect(obj.textModulesData.map((x) => x.id)).toEqual(['level', 'title', 'next']);
    expect(obj.textModulesData.slice(0, 2).map((x) => x.body)).toEqual(['الاحتراف', 'قائد']);
    expect(obj).toMatchObject({ subheader: { defaultValue: { value: 'عضو المجتمع' } } });
    world({ ...google, wpass_issue: issued(SERIAL, { member: false }) }); // Community Members only
    expect((await m.onRequestPost({ request: post({ member: true, customerId: 'c1', token: 't', lang: 'en' }), env: G })).status).toBe(409);
  });

  test('Google: a changed session is written by the server, with a silent note; a cancelled one goes inactive', async () => {
    const m = await load('functions/api/google-wallet.js');
    const data = { rows: [row], sess, lockers: [], booking: row.id, member: false, gone: false };
    const batch = [{ serial: row.id, kind: 'booking', lang: 'en', sig: 'a', changed: 1, moved: true, data }, { serial: 'dddddd000004', kind: 'booking', lang: 'en', sig: 'b', changed: 2, moved: true, data: { ...data, rows: [{ ...row, id: 'dddddd000004', status: 'cancelled' }] } }];
    const calls = world({ ...google, wpass_batch: batch, wpass_done: null, 'https://walletobjects.googleapis.com/': {} });
    const drain = (e: Record<string, unknown>, key: string) => m.onRequestPost({ request: post({ drain: true }, { 'x-drain-key': key }), env: e });
    expect((await drain({ ...G, PUSH_DRAIN_KEY: undefined }, KEY)).status).toBe(501);
    expect((await drain(G, 'wrong')).status).toBe(403);
    expect(calls).toHaveLength(0);
    expect(await (await drain(G, KEY)).json()).toEqual({ ok: true, synced: 2, waiting: 0 });
    const puts = calls.filter((c) => c.method === 'PUT');
    expect(puts.map((c) => c.url.split('/v1/')[1])).toEqual(['eventTicketClass/338.mm_s_s1', `eventTicketObject/338.mm_${row.id}`, 'eventTicketObject/338.mm_dddddd000004']); // the class once
    expect(puts[1].body).toMatchObject({ state: 'ACTIVE', messages: [{ messageType: 'TEXT', header: 'Changed' }] });
    expect(JSON.stringify(puts[1].body)).not.toContain('NOTIFY');
    expect(puts[2].body).toMatchObject({ state: 'INACTIVE' });
    expect(puts[2].body!.messages).toBeUndefined();
    expect(calls.find((c) => c.url.includes('wpass_done'))!.body).toMatchObject({ p_platform: 'google', p_done: [{ serial: row.id }, { serial: 'dddddd000004' }], p_back: [] });
  });
});
