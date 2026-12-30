import { test, expect } from '@playwright/test';
import { freshModule } from './helpers/fresh-module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { unzipSync, strFromU8 } from 'fflate';

// The Pages Functions never run under the suite's test server (python -m http.server), so a
// middleware rule that 404s an app asset, or a Wallet pass that is wrong on the phone, only ever
// showed in production. These call the functions directly, the way Cloudflare does, with the
// network stubbed. Each test imports a fresh copy so module-level state does not leak.

type Ctx = { request: Request; env?: Record<string, string>; next?: () => Response };
type Fn = (ctx: Ctx) => Promise<Response>;
// A fresh copy per call (tests/helpers/fresh-module.ts): its throttles and budgets are its own.
async function load(rel: string, name: string): Promise<Fn> {
  return (await freshModule(rel))[name] as Fn;
}

test.describe('the middleware', () => {
  test('MM_HOLD=on answers pages with the hold page and /api with a 503; files and an unset hold pass', async () => {
    const onRequest = await load('functions/_middleware.js', 'onRequest');
    const req = (path: string, html = true) => new Request('https://site.test' + path, { headers: html ? { 'sec-fetch-mode': 'navigate' } : {} });
    const on = { MM_HOLD: 'on' };
    const page = await onRequest({ request: req('/bookings'), env: on, next: () => new Response('asset') });
    expect(page.status).toBe(503);
    expect(page.headers.get('cache-control')).toBe('no-store');
    const body = await page.text();
    expect(body).toContain("We'll be back in a few minutes");
    expect(body).toContain('سنعود خلال دقائق');
    const api = await onRequest({ request: req('/api/booking-confirm', false), env: on, next: () => new Response('asset') });
    expect(api.status).toBe(503);
    const file = await onRequest({ request: req('/app.js', false), env: on, next: () => new Response('asset') });
    expect(await file.text()).toBe('asset');
    const off = await onRequest({ request: req('/'), env: {}, next: () => new Response('asset') });
    expect(await off.text()).toBe('asset');
  });

  test('MM_HOLD=on also answers the shell when the service worker refreshes it, marked so the worker can tell', async () => {
    // An installed device never navigates to the server: its worker serves the cached app and
    // refreshes it with a plain fetch of / - which used to get the real app back, hold or not.
    const onRequest = await load('functions/_middleware.js', 'onRequest');
    const on = { MM_HOLD: 'on' };
    for (const path of ['/', '/index.html', '/my-bookings', '/bookings/waitlist']) {
      const res = await onRequest({ request: new Request('https://site.test' + path), env: on, next: () => new Response('app') });
      expect(res.status, path).toBe(503);
      expect(res.headers.get('x-mm-hold'), path).toBe('1');
    }
    const api = await onRequest({ request: new Request('https://site.test/api/hold'), env: on, next: () => new Response('x') });
    expect(api.status).toBe(503);
    expect(api.headers.get('x-mm-hold')).toBe('1');
    for (const file of ['/app.js?v=1', '/styles.css', '/lang/ar.json'])
      expect(await (await onRequest({ request: new Request('https://site.test' + file), env: on, next: () => new Response('asset') })).text(), file).toBe('asset');
  });

  test('a control character in the address is a 404, never an exception', async () => {
    // Decoded, %0d%0a reached the Location header of the live host's staff redirect and the
    // Response constructor threw (a 500).
    const onRequest = await load('functions/_middleware.js', 'onRequest');
    for (const path of ['/bookings/%0d%0ax', '/bookings/a%0ab', '/x%00y'])
      expect((await onRequest({ request: new Request('https://micromobilityrentals.pages.dev' + path), next: () => new Response('asset') })).status, path).toBe(404);
    const ok = await onRequest({ request: new Request('https://micromobilityrentals.pages.dev/bookings/waitlist?session=4'), next: () => new Response('asset') });
    expect(ok.status).toBe(302);
    expect(ok.headers.get('location')).toBe('https://staff.micromobility.sa/bookings/waitlist?session=4');
  });

  test('the well-known address for changing a password leads to it, and is never cached', async () => {
    const onRequest = await load('functions/_middleware.js', 'onRequest');
    const go = (host: string) => onRequest({ request: new Request(`https://${host}/.well-known/change-password`), next: () => new Response('asset') });
    const rider = await go('experiences.micromobility.sa');
    expect(rider.status).toBe(302);
    expect(rider.headers.get('location')).toBe('/account/password');
    expect(rider.headers.get('cache-control')).toBe('no-store');
    expect((await go('staff.micromobility.sa')).headers.get('location')).toBe('/settings');
  });

  const status = async (path: string) => {
    const onRequest = await load('functions/_middleware.js', 'onRequest');
    const res = await onRequest({ request: new Request('https://site.test' + path), next: () => new Response('asset') });
    return res.status;
  };

  test('serves the phone-number rules the "Looks off" check reads', async () => {
    // Blocked with the configs, production answered it 404 and every phone passed the check.
    expect(await status('/assets/phone-rules.json?v=1.13.13')).toBe(200);
    for (const ok of ['/', '/manifest.json', '/lang/ar.json', '/cities/sa.json', '/assets/tag-jcc.svg', '/staff/', '/.well-known/security.txt'])
      expect(await status(ok), ok).toBe(200);
  });

  test('still hides configs, sources and local databases, at any depth', async () => {
    for (const hidden of [
      '/assets/other.json', '/package.json', '/AGENTS.md', '/app.src.html', '/tests/x.png', '/scripts/deploy-now.sh',
      '/functions/api/wallet-pass.js', '/design_handoff_erp_reskin/a.html', '/.gitignore',
      '/visual/analytics.visual.ts', '/visual/x.png', '/playwright.visual.config.ts',
      // wrangler's dev state is tracked in git: the dotfile rule only read the LAST segment.
      '/.wrangler/state/v3/cache/miniflare-CacheObject/metadata.sqlite',
      '/.wrangler/state/v3/observability/x/metadata.sqlite-wal',
      '/assets/.cache/thing.png', '/data/app.db', '/x.sqlite-shm', '/%2Ewrangler/state/a.txt',
    ]) expect(await status(hidden), hidden).toBe(404);
  });
});

test.describe('the error ping to Discord', () => {
  const site = 'https://site.test';
  async function ping(onRequestPost: Fn, body: unknown, headers: Record<string, string> = {}) {
    return onRequestPost({
      request: new Request(site + '/api/log-error', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: site, 'cf-connecting-ip': '198.51.100.1', ...headers },
        body: JSON.stringify(body),
      }),
      env: { DISCORD_WEBHOOK: 'https://discord.test/hook' },
    });
  }
  let sent: { content: string; allowed_mentions?: { parse: string[] } }[] = [];
  const realFetch = globalThis.fetch;
  test.beforeEach(() => {
    sent = [];
    globalThis.fetch = (async (_u: unknown, init?: RequestInit) => { sent.push(JSON.parse(String(init?.body))); return new Response('{}'); }) as typeof fetch;
  });
  test.afterEach(() => { globalThis.fetch = realFetch; });

  test('cannot ping the channel or break out of its code blocks', async () => {
    const post = await load('functions/api/log-error.js', 'onRequestPost');
    const res = await ping(post, { msg: 'boom\n```\n@everyone look', src: 'a`b', ua: '@here <@123>' });
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].allowed_mentions).toEqual({ parse: [] });
    expect(sent[0].content).not.toMatch(/@(everyone|here)|<@123>/);
    expect(sent[0].content.match(/```/g)).toHaveLength(2); // only the block the function opens and closes
  });

  test('one sender posting junk does not silence another sender', async () => {
    const post = await load('functions/api/log-error.js', 'onRequestPost');
    // A sender of its own: the module's throttle outlives a test, and another test in this
    // worker may already have pinged from the default address.
    const junk = { 'cf-connecting-ip': '198.51.100.77' };
    await ping(post, { msg: 'junk' }, junk);
    expect(await (await ping(post, { msg: 'junk again' }, junk)).json()).toMatchObject({ skipped: 'throttled' });
    await ping(post, { msg: 'a real error' }, { 'cf-connecting-ip': '203.0.113.9' });
    expect(sent.map((s) => s.content.includes('a real error'))).toEqual([false, true]);
  });

  test('forwards nothing that did not come from the site itself', async () => {
    const post = await load('functions/api/log-error.js', 'onRequestPost');
    const res = await ping(post, { msg: 'x' }, { origin: 'https://evil.test' });
    expect(res.status).toBe(403);
    expect(await res.json()).toHaveProperty('ok', false); // still a function's JSON answer: CI's probe reads it
    expect(sent).toHaveLength(0);
  });
});

test.describe('the Apple Wallet pass', () => {
  // A throwaway signing identity, made with OpenSSL (tests/fixtures/wallet, password secret123): a
  // self-signed test CA standing in for Apple's WWDR certificate, a "Pass Type ID" certificate under
  // it, and the .p12 in the encoding Keychain Access still exports (3DES key, RC2-40 certificates,
  // SHA-1 MAC) - the one the signer has to open in production.
  const FIX = resolve(__dirname, 'fixtures', 'wallet');
  const p12b64 = readFileSync(resolve(FIX, 'test-pass.p12')).toString('base64');
  const wwdrDer = new Uint8Array(readFileSync(resolve(FIX, 'test-ca.der')));
  const PW = 'secret123';

  const booking = { id: 'abcdef123456', session_id: 's1', session_date: '2026-09-23', session_day: 'Wednesday', queue_num: 7, name: 'Rider', status: 'waiting', approval: null as string | null, price: 50 };
  const circuit = { id: 's1', event_kind: 'rental', ride_kind: null as string | null, bike_slots: JSON.stringify({ _time: '21:00 - 23:00' }), meet_url: null as string | null, needs_approval: false, hide_queue: false };
  const realFetch = globalThis.fetch;
  let sessionUrls: string[] = [];
  // One copy of the function per test, as one isolate serves many passes: a copy per pass opened the .p12 afresh each
  // time (about a second; the function keeps the opened signer for its isolate), and the non-bike test's two dozen passes
  // ran into the 30 s limit on a busy machine (bug hunt 2026-11-18). Each test still starts from a fresh copy.
  let walletPost: Fn | null = null;
  test.beforeEach(() => { walletPost = null; });
  test.afterEach(() => { globalThis.fetch = realFetch; });

  async function pass(b: typeof booking, sess: Record<string, unknown> | null, pw = PW, party: { rows?: (typeof booking)[]; groupIds?: string[] } = {}) {
    sessionUrls = [];
    globalThis.fetch = (async (u: string | URL | Request) => {
      const url = String(u);
      if (url.includes('/rpc/my_bookings')) return new Response(JSON.stringify([b, ...(party.rows || [])]));
      if (url.includes('/rpc/list_sessions')) { sessionUrls.push(url); return new Response(JSON.stringify(sess ? [sess] : [])); }
      if (url.includes('/rpc/customer_blood_type')) return new Response(JSON.stringify('O+'));
      if (url.includes('apple.com')) return new Response(wwdrDer);
      return new Response('', { status: 404 });
    }) as typeof fetch;
    const post = walletPost ??= await load('functions/api/wallet-pass.js', 'onRequestPost');
    const res = await post({
      request: new Request('https://site.test/api/wallet-pass', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: b.id, ...(party.groupIds ? { groupIds: party.groupIds } : {}) }) }),
      env: { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: pw, APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
    });
    if (res.headers.get('content-type') !== 'application/vnd.apple.pkpass') return { status: res.status, body: await res.json(), json: null, files: null };
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    return { status: res.status, body: null, json: JSON.parse(strFromU8(files['pass.json'])), files };
  }

  // The owner, 2026-10-06: "make sure that the apple pass booking cards are themed the same way the event picker
  // card is themed": each kind of ride's pass takes its event card's colours and art (pass-images.js RIDE_IMAGES).
  test('each pass wears its event card’s colours, strip and mark', async () => {
    const P = await import('../scripts/wallet/pass-images.js' as string);
    const comm = (k: string, x: Record<string, unknown> = {}) => ({ ...circuit, event_kind: 'community', ride_kind: k, needs_approval: false, ...x });
    const cases: [string, Record<string, unknown>, string, string, string][] = [
      ['jcc', circuit, 'rgb(6,52,111)', 'rgb(255,255,255)', 'rgb(159,213,238)'],
      ['saturday', comm('saturday'), 'rgb(230,247,239)', 'rgb(11,61,44)', 'rgb(10,80,56)'], // the palms' mint (the session themes, 2026-12-30)
      ['swim', comm('swim'), 'rgb(13,125,143)', 'rgb(255,255,255)', 'rgb(236,251,253)'], // pool blue with the lane ropes (the owner's picks, 2026-12-10)
      ['workshop', comm('workshop'), 'rgb(15,63,60)', 'rgb(255,255,255)', 'rgb(251,191,36)'], // deep teal with the three rings (2026-12-30)
      ['fri', comm('fri'), 'rgb(154,52,18)', 'rgb(255,255,255)', 'rgb(255,224,204)'], // the first light (2026-12-30)
      ['wed', comm('wed'), 'rgb(47,77,104)', 'rgb(255,255,255)', 'rgb(255,226,163)'], // the blue hour with the fountain (2026-12-30)
      ['runher', comm('runher', { location: 'JYC' }), 'rgb(255,255,255)', 'rgb(20,48,77)', 'rgb(194,65,110)'],
      ['event', comm('event', { location: 'JYC' }), 'rgb(248,243,255)', 'rgb(46,16,101)', 'rgb(100,37,203)'],
    ];
    const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64');
    for (const [kind, sess, bg, fg, label] of cases) {
      const r = await pass(booking, sess);
      expect(r.status, kind).toBe(200);
      expect([r.json.backgroundColor, r.json.foregroundColor, r.json.labelColor], kind).toEqual([bg, fg, label]);
      // a pass on a dark field keeps the pass's own white logo: its set holds the strip alone
      for (const f of ['strip@2x.png', 'logo@2x.png', 'strip@3x.png']) expect(b64(r.files![f]), `${kind} ${f}`).toBe(P.RIDE_IMAGES[kind][f] ?? P.PASS_IMAGES[f]);
    }
    // the art differs where the cards do: the circuit's navy strip is not Experiences' white one
    expect(P.RIDE_IMAGES.jcc['strip@2x.png']).not.toBe(P.RIDE_IMAGES.saturday['strip@2x.png']);
    expect(P.RIDE_IMAGES.runher['logo@2x.png']).not.toBe(P.RIDE_IMAGES.saturday['logo@2x.png']);
    expect(P.RIDE_IMAGES.swim['strip@2x.png']).not.toBe(P.RIDE_IMAGES.saturday['strip@2x.png']); // the water, not the pattern
    // a strip of its own per themed kind (the owner's picks on the session themes page, 2026-12-10): no two alike
    const themed = ['saturday', 'wed', 'fri', 'swim', 'workshop', 'yoga', 'farm', 'paint', 'snd96', 'runher', 'vlap', 'defe5k', 'ktri', 'jcc'];
    expect(new Set(themed.map((k) => P.RIDE_IMAGES[k]['strip@2x.png'])).size).toBe(themed.length);
    // an event names the place staff gave it
    const ev = await pass(booking, comm('event', { location: 'JYC' }));
    expect(ev.json.eventTicket.backFields.find((f: { key: string }) => f.key === 'venue').value).toBe('Jeddah Yacht Club');
  });

  // The owner, 2026-10-18: "make sure all non-cycling related sessions dont include anything about cycling
  // anywhere". A pool session, T100, an event, the runs and the Victory Lap: no ride, rider or bike anywhere a
  // rider reads on the pass, even with a bike type left on the booking, on a party and on a ride staff approve.
  test('a session that is not a bike ride never talks about riding or a bike', async () => {
    const CYCLING = /\b(ride|rides|rider|riders|riding|bike|bikes|cycling|cycle)\b/i;
    type Field = { label: string; value: unknown };
    type Pass = { description: string; semantics: { eventName: string; venueName: string }; locations?: { relevantText: string }[]; eventTicket: Record<string, Field[]> };
    const shown = (j: Pass) => {
      const t = j.eventTicket;
      const fields = [...t.headerFields, ...t.primaryFields, ...t.secondaryFields, ...t.auxiliaryFields, ...t.backFields];
      return [j.description, j.semantics.eventName, j.semantics.venueName, ...(j.locations || []).map((l) => l.relevantText),
        ...fields.flatMap((f) => [f.label, String(f.value)])].join('\n');
    };
    const road = { ...booking, name: 'Sara', type_preference: 'Road' } as typeof booking;
    const mate = { ...road, id: 'mate01', queue_num: 8, name: 'Mate' };
    const comm = (k: string, x: Record<string, unknown> = {}) => ({ ...circuit, event_kind: 'community', ride_kind: k, needs_approval: false, ...x });
    for (const [kind, time] of [['swim', '07:00 - 08:30'], ['workshop', '18:00 - 20:00'], ['event', '19:00 - 22:00'], ['runher', '05:30 - 06:00'], ['defe5k', '06:00 - 08:00'], ['vlap', '15:00 - 16:00']]) {
      const sess = comm(kind, { bike_slots: JSON.stringify({ _time: time }) });
      for (const r of [await pass(road, sess), await pass(road, sess, PW, { rows: [mate], groupIds: [road.id, mate.id] }), await pass({ ...road, approval: 'approved' }, { ...sess, needs_approval: true })]) {
        expect(r.status, kind).toBe(200);
        expect(shown(r.json), kind).not.toMatch(CYCLING);
        expect(r.json.eventTicket.auxiliaryFields.find((f: { key: string }) => f.key === 'bike'), kind).toBeUndefined();
      }
    }
    // each says who it is for in its own words
    const label = async (k: string, party = false) => (await pass(road, comm(k), PW, party ? { rows: [mate], groupIds: [road.id, mate.id] } : {})).json.eventTicket.primaryFields;
    // the number alone over a strip whose art fills its end (2026-12-09); the name on the row below
    const second = async (k: string) => (await pass(road, comm(k))).json.eventTicket.secondaryFields.find((f: { key: string }) => f.key === 'riders').label;
    expect((await label('defe5k')).map((f: { label: string }) => f.label)).toEqual(['RUNNER NO.']);
    expect(await second('defe5k')).toBe('RUNNER');
    expect((await label('vlap')).map((f: { label: string }) => f.label)).toEqual(['ATHLETE NO.']);
    expect(await second('vlap')).toBe('ATHLETE');
    expect((await label('swim', true)).find((f: { key: string }) => f.key === 'riders')).toMatchObject({ label: 'PARTICIPANTS', value: '2 participants' });
    // the Victory Lap and the DEFE run are not the Saturday ride: their own colours and, since 2026-12-09, their own art
    const P = await import('../scripts/wallet/pass-images.js' as string);
    const vl = await pass(road, comm('vlap'));
    expect(vl.json.labelColor).toBe('rgb(91,63,214)');
    expect(Buffer.from(vl.files!['strip@2x.png']).toString('base64')).toBe(P.VLAP_IMAGES['strip@2x.png']);
    expect(Buffer.from(vl.files!['logo@2x.png']).toString('base64')).toBe(P.VLAP_IMAGES['logo@2x.png']);
    expect((await pass(road, comm('defe5k'))).json.labelColor).toBe('rgb(138,32,82)');
    // a bike ride still says so
    const sat = await pass(road, comm('saturday', { bike_slots: JSON.stringify({ _time: '05:30 - 06:00' }) }));
    expect(sat.json.eventTicket.secondaryFields.find((f: { key: string }) => f.key === 'riders').label).toBe('RIDER');
    expect(sat.json.eventTicket.secondaryFields.find((f: { key: string }) => f.key === 'start').label).toBe('RIDE STARTS');
  });

  // Yoga (2026-11-12): its own cream and clay, its sunset strip, when it ends and what to bring, the venue staff gave
  // it, and nothing about riding.
  test('a yoga pass wears its own look, says when it ends and to bring a mat, and never talks about riding', async () => {
    const CYCLING = /\b(ride|rides|rider|riders|riding|bike|bikes|cycling|cycle)\b/i;
    const yg = { ...circuit, event_kind: 'community', ride_kind: 'yoga', location: 'SILKDEER', meet_url: 'https://maps.app.goo.gl/TfCSEPEPxA4C5f7d7', bike_slots: JSON.stringify({ _time: '16:00 - 17:30' }) };
    const r = await pass({ ...booking, name: 'Sara', price: 0 }, yg);
    expect(r.status).toBe(200);
    expect([r.json.backgroundColor, r.json.foregroundColor, r.json.labelColor]).toEqual(['rgb(243,233,246)', 'rgb(64,32,79)', 'rgb(109,52,133)']); // lilac with plum since 2026-12-10
    const t = r.json.eventTicket, f = (list: { key: string }[], k: string) => list.find((x) => x.key === k) as { label: string; value: string } | undefined;
    expect(f(t.headerFields, 'time')).toMatchObject({ label: 'STARTS', value: '4:00 PM' });
    expect(f(t.secondaryFields, 'start')).toBeUndefined();
    expect(f(t.secondaryFields, 'end')).toMatchObject({ label: 'ENDS', value: '5:30 PM' });
    expect(f(t.auxiliaryFields, 'bring')).toMatchObject({ label: 'BRING', value: 'Yoga mat' });
    expect(f(t.backFields, 'venue')!.value).toBe('SILKDEER');
    expect(f(t.secondaryFields, 'riders')!.label).toBe('PARTICIPANT');
    const shown = [r.json.description, r.json.semantics.eventName, ...['headerFields', 'primaryFields', 'secondaryFields', 'auxiliaryFields', 'backFields'].flatMap((k) => t[k].flatMap((x: { label: string; value: unknown }) => [x.label, String(x.value)]))].join('\n');
    expect(shown).not.toMatch(CYCLING);
    const P = await import('../scripts/wallet/pass-images.js' as string);
    expect(Buffer.from(r.files!['strip@2x.png']).toString('base64')).toBe(P.YOGA_IMAGES['strip@2x.png']);
  });

  // The Tee Painting Workshop (2026-11-23): canvas and the paint's red, its splash strip, when it ends, the venue, the price,
  // and nothing about riding or how to pay (the way to pay is announced later).
  test('a tee painting pass wears its own look, says when it ends, and never says how to pay or talks about riding', async () => {
    const CYCLING = /\b(ride|rides|rider|riders|riding|bike|bikes|cycling|cycle)\b/i;
    const tp = { ...circuit, event_kind: 'community', ride_kind: 'paint', paid_ride: true, price: 130, location: 'Red Mug Caffe', meet_url: 'https://maps.app.goo.gl/PrRpv2rXTSKH7meJ8', bike_slots: JSON.stringify({ _time: '15:00 - 18:00' }) };
    const r = await pass({ ...booking, name: 'Sara', price: 130 }, tp);
    expect(r.status).toBe(200);
    expect([r.json.backgroundColor, r.json.foregroundColor, r.json.labelColor]).toEqual(['rgb(255,253,247)', 'rgb(31,42,68)', 'rgb(199,54,43)']);
    const t = r.json.eventTicket, f = (list: { key: string }[], k: string) => list.find((x) => x.key === k) as { label: string; value: string } | undefined;
    expect(f(t.headerFields, 'time')).toMatchObject({ label: 'STARTS', value: '3:00 PM' });
    expect(f(t.secondaryFields, 'start')).toBeUndefined();
    expect(f(t.secondaryFields, 'end')).toMatchObject({ label: 'ENDS', value: '6:00 PM' });
    expect(f(t.backFields, 'venue')!.value).toBe('Red Mug Caffe');
    expect(f(t.backFields, 'pay')).toBeUndefined();
    const shown = [r.json.description, r.json.semantics.eventName, ...['headerFields', 'primaryFields', 'secondaryFields', 'auxiliaryFields', 'backFields'].flatMap((k) => t[k].flatMap((x: { label: string; value: unknown }) => [x.label, String(x.value)]))].join('\n');
    expect(shown).not.toMatch(CYCLING);
    expect(shown).not.toMatch(/booth/i);
    const P = await import('../scripts/wallet/pass-images.js' as string);
    expect(Buffer.from(r.files!['strip@2x.png']).toString('base64')).toBe(P.PAINT_IMAGES['strip@2x.png']);
  });

  // Bug hunt 2026-11-18: every kind with no bikes has art of its own, never the default strip's bicycles (the Farm House
  // Night had none and wore them); and a session read that fails refuses the pass, never a circuit bike pass in its place.
  test('a session with no bikes never wears the bicycles, and a failed session read issues no pass', async () => {
    const P = await import('../scripts/wallet/pass-images.js' as string);
    const src = readFileSync(resolve(__dirname, '../scripts/wallet/wallet-pass.src.js'), 'utf8');
    const noBike = Object.keys(new Function(`return ${/const NO_BIKE = (\{[^}]*\});/.exec(src)![1]}`)() as Record<string, boolean>);
    expect(noBike).toContain('farm');
    for (const k of noBike) {
      expect(P.RIDE_IMAGES[k], k).toBeTruthy();
      expect(P.RIDE_IMAGES[k]['strip@2x.png'], k).not.toBe(P.PASS_IMAGES['strip@2x.png']);
    }
    const farm = { ...circuit, event_kind: 'community', ride_kind: 'farm', needs_approval: false, bike_slots: JSON.stringify({ _time: '16:30 - 20:30' }) };
    const r = await pass({ ...booking, price: 0 }, farm);
    expect(r.status).toBe(200);
    expect(Buffer.from(r.files!['strip@2x.png']).toString('base64')).not.toBe(P.PASS_IMAGES['strip@2x.png']);
    for (const answer of [() => new Response('', { status: 502 }), () => { throw new Error('timeout'); }, () => new Response('{"message":"x"}')]) {
      globalThis.fetch = (async (u: string | URL | Request) => {
        const url = String(u);
        if (url.includes('/rpc/my_bookings')) return new Response(JSON.stringify([booking]));
        if (url.includes('/rpc/list_sessions')) return answer();
        if (url.includes('apple.com')) return new Response(wwdrDer);
        return new Response('', { status: 404 });
      }) as typeof fetch;
      const post = await load('functions/api/wallet-pass.js', 'onRequestPost');
      const res = await post({
        request: new Request('https://site.test/api/wallet-pass', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: booking.id }) }),
        env: { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: PW, APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
      });
      expect(res.status).toBe(503);
      expect(await res.json()).toMatchObject({ ok: false, error: 'session unavailable' });
    }
  });

  // The Saturday Social Ride's booking number (the owner, 2026-10-25): its list is out and the rider is on it,
  // so the pass shows the number the app's card shows; the code keeps the ref alone. The pool shows none.
  test('a published Saturday ride shows the booking number on the pass, its code still number-free', async () => {
    const sat = { ...circuit, event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: false, bike_slots: JSON.stringify({ _time: '05:30 - 06:00' }) };
    const b = { ...booking, approval: 'approved', queue_num: 12 };
    const r = await pass(b, sat);
    expect(r.status).toBe(200);
    expect(r.json.eventTicket.primaryFields.find((f: { key: string }) => f.key === 'queue')).toMatchObject({ label: 'BOOKING NO.', value: '#12' });
    expect(r.json.barcodes[0].message).not.toContain('-12-');
    const swim = await pass(b, { ...sat, ride_kind: 'swim' });
    expect(swim.json.eventTicket.primaryFields.find((f: { key: string }) => f.key === 'queue').value).not.toContain('#12');
  });

  // The breakfast spot told at a time staff choose (2026-10-06): the meeting point shows at once (20261006170000);
  // a row that came without it while held (a database before that) must not read as the circuit on the pass.
  test('a ride whose breakfast spot is told later still gives its meeting point; without one it pins no place', async () => {
    const at = new Date(Date.now() + 864e5).toISOString();
    const sat = { ...circuit, event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: false, reveal_at: at };
    const meet = 'https://www.google.com/maps/place/Meet/@21.6012,39.1101,17z';
    const shown = await pass({ ...booking, approval: 'approved' }, { ...sat, meet_url: meet });
    const dir = shown.json.eventTicket.backFields.find((f: { key: string }) => f.key === 'directions');
    expect(dir.value).toBe(meet);
    expect(shown.json.locations[0]).toMatchObject({ latitude: 21.6012, longitude: 39.1101 });
    const blank = await pass({ ...booking, approval: 'approved' }, { ...sat, meet_url: null });
    expect(blank.json.eventTicket.backFields.find((f: { key: string }) => f.key === 'directions')).toBeUndefined();
    expect(blank.json.locations).toBeUndefined();
    expect(blank.json.semantics.venueLocation).toBeUndefined();
  });

  test('a ride that ends at midnight or later expires the next day, not before it starts', async () => {
    const { json } = await pass(booking, { ...circuit, bike_slots: JSON.stringify({ _time: '21:00 - 00:30' }) });
    expect(json.semantics.eventStartDate).toBe('2026-09-23T21:00:00+03:00');
    expect(json.expirationDate).toBe('2026-09-24T00:30:00+03:00');
    expect(json.relevantDate).toBe('2026-09-23T20:15:00+03:00');
    // Asking for the one session, not every session ever run.
    expect(sessionUrls[0]).toContain('/rpc/list_sessions?id=eq.s1');
  });

  test("a party pass counts the rider's live bookings on this ride only", async () => {
    const mate = { ...booking, id: 'mate01', queue_num: 8, name: 'Mate' };
    const gone = { ...booking, id: 'gone01', queue_num: 9, name: 'Gone', status: 'cancelled' };
    const other = { ...booking, id: 'othr01', session_id: 's2', queue_num: 3, name: 'Other night' };
    const { json } = await pass(booking, circuit, PW, { rows: [mate, gone, other], groupIds: [booking.id, mate.id, gone.id, other.id] });
    const riders = json.eventTicket.primaryFields.find((f: { key: string }) => f.key === 'riders');
    expect(riders.value).toBe('2 riders');
  });

  test('the directions link is a link, and the circuit is where the circuit ride meets', async () => {
    const { json } = await pass(booking, circuit);
    const dir = json.eventTicket.backFields.find((f: { key: string }) => f.key === 'directions');
    expect(dir.value).toMatch(/^https:\/\//);
    expect(dir.attributedValue).toBe(`<a href="${dir.value}">Open in Maps</a>`);
    expect(json.locations[0]).toMatchObject({ latitude: 21.6266, longitude: 39.1099 });
    expect(json.barcodes[0].message).toBe('MMC-7-abcdef');
  });

  test('a ride that meets elsewhere is placed there, or not at all', async () => {
    const pool = { ...circuit, event_kind: 'community', ride_kind: 'swim', needs_approval: false };
    const pinned = await pass(booking, { ...pool, meet_url: 'https://www.google.com/maps/place/Pool/@21.5433,39.1728,17z' });
    expect(pinned.json.locations[0]).toMatchObject({ latitude: 21.5433, longitude: 39.1728 });
    expect(pinned.json.locations[0].relevantText).not.toContain('Circuit');
    const short = await pass(booking, { ...pool, meet_url: 'https://maps.app.goo.gl/abc123' });
    expect(short.json.locations).toBeUndefined();
    expect(short.json.semantics.venueLocation).toBeUndefined();
  });

  test('a ride staff approve issues a pass only once approved and published, and never with its number in the QR', async () => {
    const sat = { ...circuit, event_kind: 'community', ride_kind: null, needs_approval: true, hide_queue: false, bike_slots: JSON.stringify({ _time: '05:30 - 06:00' }) };
    expect((await pass({ ...booking, approval: 'pending' }, sat)).status).toBe(409);
    expect((await pass({ ...booking, approval: 'approved' }, { ...sat, hide_queue: true })).status).toBe(409);
    expect((await pass({ ...booking, approval: 'approved' }, null)).status).toBe(503); // cannot be checked
    const ok = await pass({ ...booking, approval: 'approved' }, sat);
    expect(ok.status).toBe(200);
    expect(ok.json.barcodes[0].message).toBe('MMC-abcdef');
    expect(ok.json.barcode.message).toBe('MMC-abcdef');
  });

  test('add-ons and the TOTAL come from the booking and the shop, never from what the device sends', async () => {
    const withGel = { ...booking, addons: JSON.stringify([{ id: 'gel', qty: 2 }]) };
    const run = async (inventory: Response) => {
      globalThis.fetch = (async (u: string | URL | Request) => {
        const url = String(u);
        if (url.includes('/rpc/my_bookings')) return new Response(JSON.stringify([withGel]));
        if (url.includes('/rpc/list_sessions')) return new Response(JSON.stringify([circuit]));
        if (url.includes('/rest/v1/inventory')) return inventory;
        if (url.includes('apple.com')) return new Response(wwdrDer);
        return new Response('', { status: 404 });
      }) as typeof fetch;
      const post = await load('functions/api/wallet-pass.js', 'onRequestPost');
      const res = await post({
        request: new Request('https://site.test/api/wallet-pass', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: withGel.id, addons: [{ n: 'Gold bar', q: 1, p: 99999 }] }) }),
        env: { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: PW, APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
      });
      return JSON.parse(strFromU8(unzipSync(new Uint8Array(await res.arrayBuffer()))['pass.json']));
    };
    const json = await run(new Response(JSON.stringify([{ id: 'gel', name: 'Energy gel', price: 10 }])));
    const back = json.eventTicket.backFields.find((f: { key: string }) => f.key === 'addons');
    expect(back.value).toBe('Energy gel x2 - SAR 20');
    expect(JSON.stringify(json)).not.toContain('Gold bar');
    expect(json.eventTicket.auxiliaryFields.find((f: { key: string }) => f.key === 'total').value).toBe('SAR 70');
    // the shop could not be read: no add-ons named, and no TOTAL rather than a wrong one
    const blind = await run(new Response('', { status: 500 }));
    expect(blind.eventTicket.backFields.find((f: { key: string }) => f.key === 'addons')).toBeUndefined();
    expect(blind.eventTicket.auxiliaryFields.find((f: { key: string }) => f.key === 'total')).toBeUndefined();
  });

  // The owner, 2026-11-05: "in apple pass card make sure to differentiate too". Until then this event fell through to a
  // Saturday ride's pass, RIDER and BIKE COLLECTION on it.
  test('the Blood Donation pass: a donor is dark green with their type, a visitor is white and says so, neither talks of a ride', async () => {
    const bd = { id: '2099-11-05-bd', event_kind: 'community', ride_kind: 'blood', bike_slots: JSON.stringify({ _time: '17:00 - 23:00' }), meet_url: 'https://maps.app.goo.gl/U77D5RvQPagN8Yke8', needs_approval: false, hide_queue: true, location: 'JCC', title: null };
    const base = { ...booking, id: 'abcdefbd', session_id: bd.id, session_date: '2099-11-05', session_day: 'Thursday', price: 0, name: 'Sara Haddad', type_preference: 'None', blood_club: 'Jeddah Club' };
    const donor = await pass({ ...base, blood_role: null } as unknown as typeof booking, bd);
    const visitor = await pass({ ...base, blood_role: 'visitor', blood_club: '' } as unknown as typeof booking, bd);
    const f = (j: Record<string, Record<string, { key: string; label: string; value: string }[]>>, sect: string, k: string) => j.eventTicket[sect].find((x) => x.key === k);
    // the two differ at a glance, even collapsed: the colours, the strip, and the header
    expect(donor.json.backgroundColor).toBe('rgb(160,15,51)');
    expect(visitor.json.backgroundColor).toBe('rgb(255,245,246)');
    expect(f(donor.json, 'headerFields', 'role')!.value).toBe('DONOR');
    expect(f(visitor.json, 'headerFields', 'role')!.value).toBe('VISITOR');
    expect(strFromU8(donor.files!['strip.png'])).not.toBe(strFromU8(visitor.files!['strip.png']));
    expect(strFromU8(donor.files!['logo.png'])).not.toBe(strFromU8(visitor.files!['logo.png']));
    expect(f(donor.json, 'primaryFields', 'queue')!.label).toBe('DONOR NO.');
    expect(f(visitor.json, 'primaryFields', 'queue')!.label).toBe('VISITOR NO.');
    // only the number on the strip, so the name never runs over the word at its end
    expect(donor.json.eventTicket.primaryFields).toHaveLength(1);
    expect(f(donor.json, 'secondaryFields', 'riders')!.value).toBe('Sara Haddad');
    // a donor's blood type, never a visitor's
    // on the back only (2026-12-09): health data stays off the front the lock screen shows
    expect(f(donor.json, 'auxiliaryFields', 'blood_type')).toBeUndefined();
    expect(f(donor.json, 'backFields', 'blood_type')!.value).toBe('O+');
    expect(f(visitor.json, 'backFields', 'blood_type')).toBeUndefined();
    // the start in the header, the end on the front: each time once (2026-12-09)
    expect(f(donor.json, 'headerFields', 'time')!.value).toBe('5:00 PM');
    expect(f(donor.json, 'secondaryFields', 'end')!.value).toBe('11:00 PM');
    expect(f(donor.json, 'backFields', 'club')!.value).toBe('Jeddah Club');
    expect(f(visitor.json, 'backFields', 'club')).toBeUndefined();
    expect(f(donor.json, 'backFields', 'venue')!.value).toBe('Jeddah Corniche Circuit');
    // a donor shows their ID at the desk; a visitor brings none
    expect(f(donor.json, 'backFields', 'help')!.value).toContain('Iqama');
    expect(f(visitor.json, 'backFields', 'help')!.value).not.toContain('Iqama');
    for (const p of [donor, visitor]) {
      const said = ['headerFields', 'primaryFields', 'secondaryFields', 'auxiliaryFields', 'backFields'].flatMap((k) => p.json.eventTicket[k].flatMap((y: { label: string; value: string }) => [y.label, y.value])).join(' | ');
      expect(said).not.toMatch(/\b(ride|rider|riders|bike|bikes)\b/i);
      expect(p.json.description).toContain('MicroMobility Blood Donation');
    }
  });

  // The Petromin form (micromobility.sa/petromin, 2026-11-11): a registration with no account, read through
  // rider_lookup by its number and mobile. Petromin pays, so no price; companions only on the back.
  test('a Petromin registration gets a pass from rider_lookup: its MMP- code, the night, no price, companions on the back only', async () => {
    const P = await import('../scripts/wallet/pass-images.js' as string);
    const found = {
      ok: true, booking_no: 'p-007', company: 'Petrolube', badge: 'A-77', name: 'Lead Rider', phone: '+966500000007', height: 175, type: 'Road', checked_in: false,
      session: { id: '2099-11-12-pm', title: "Petromin's Wednesdays", start: '2099-11-12T19:00:00+03:00', end: '2099-11-12T22:00:00+03:00', collect: '18:45', place: null },
      riders: [{ name: 'Mate Hidden', height: 160, type: 'Hybrid' }, { name: 'Kid Hidden', height: 120, type: 'Kids' }],
    };
    const env = { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: PW, APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' };
    const asked: Record<string, unknown>[] = [];
    const run = async (answer: unknown, petromin: Record<string, unknown> = { bookingNo: 'P-007', phone: '0500000007', sessionId: '2099-11-12-pm', lang: 'ar' }, e: Record<string, string> = env) => {
      globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
        const url = String(u);
        if (url === 'https://db.test/rest/v1/rpc/rider_lookup') { asked.push(JSON.parse(String(init?.body))); return new Response(JSON.stringify(answer)); }
        if (url.includes('apple.com')) return new Response(wwdrDer);
        return new Response('', { status: 404 }); // nothing else is read: no my_bookings, no session list, no shop
      }) as typeof fetch;
      const post = await load('functions/api/wallet-pass.js', 'onRequestPost');
      return post({ request: new Request('https://site.test/api/wallet-pass', { method: 'POST', body: JSON.stringify({ petromin }) }), env: e });
    };
    const res = await run(found);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/vnd.apple.pkpass');
    expect(res.headers.get('content-disposition')).toContain('petromin-P-007.pkpass');
    expect(asked[0]).toEqual({ p_booking_no: 'P-007', p_phone: '0500000007', p_session_id: '2099-11-12-pm' });
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const j = JSON.parse(strFromU8(files['pass.json']));
    type F = { key: string; label: string; value: string };
    const t = j.eventTicket as Record<string, F[]>;
    const f = (sect: string, k: string) => t[sect].find((x) => x.key === k);
    // the code the desk scanner reads for these bookings, upper-cased
    expect(j.barcodes[0].message).toBe('MMP-P-007');
    expect(j.barcode.message).toBe('MMP-P-007');
    // Petromin's red and its art
    expect(j.backgroundColor).toBe('rgb(163,59,46)');
    expect(Buffer.from(files['strip@2x.png']).toString('base64')).toBe(P.RIDE_IMAGES.petromin['strip@2x.png']);
    // the number, the night, the hand-out time, the count, the company and the lead
    expect(f('primaryFields', 'booking')!.value).toBe('P-007');
    expect(f('secondaryFields', 'riders')).toMatchObject({ label: 'RIDERS', value: '3 riders' });
    expect(f('headerFields', 'date')!.value).toBe('Thu 12 Nov');
    expect(f('secondaryFields', 'collect')).toMatchObject({ label: 'BIKES FROM', value: '6:45 PM' });
    expect(f('headerFields', 'time')!.value).toBe('7:00 PM');
    expect(f('secondaryFields', 'end')!.value).toBe('10:00 PM');
    expect(f('auxiliaryFields', 'company')!.value).toBe('Petrolube');
    expect(f('auxiliaryFields', 'lead')!.value).toBe('Lead Rider');
    expect(f('backFields', 'venue')!.value).toBe('Jeddah Corniche Circuit');
    expect(j.locations[0]).toMatchObject({ latitude: 21.6266, longitude: 39.1099 });
    // surfaces when bikes go out on the night, leaves when it ends
    expect(j.relevantDate).toBe('2099-11-12T18:45:00+03:00');
    expect(j.expirationDate).toBe('2099-11-12T22:00:00+03:00');
    // no price anywhere; the helmet comes with the bike
    const all = JSON.stringify(j);
    expect(all).not.toMatch(/\bSAR\b|TOTAL|pay at|price|rent a/i); // (MicroMobility Rentals, the organisation, may stay)
    expect(f('backFields', 'help')!.value).toContain('A helmet comes free with every bike.');
    // companions on the back alone: not on the front, the description, the semantics or the lock-screen text
    const front = JSON.stringify([t.headerFields, t.primaryFields, t.secondaryFields, t.auxiliaryFields, j.description, j.semantics, j.locations]);
    expect(front).not.toMatch(/Mate Hidden|Kid Hidden/);
    expect(f('backFields', 'riders_list')!.value).toBe('Lead Rider - Road\nMate Hidden - Hybrid\nKid Hidden - Kids');
    // one rider: their name, no count, no "booked by"
    const solo = JSON.parse(strFromU8(unzipSync(new Uint8Array(await (await run({ ...found, riders: [] })).arrayBuffer()))['pass.json']));
    expect(solo.eventTicket.secondaryFields.find((x: F) => x.key === 'riders')).toMatchObject({ label: 'RIDER', value: 'Lead Rider' });
    expect(solo.eventTicket.auxiliaryFields.find((x: F) => x.key === 'lead')).toBeUndefined();
    // a night with no hand-out time surfaces at its start
    const noCollect = JSON.parse(strFromU8(unzipSync(new Uint8Array(await (await run({ ...found, session: { ...found.session, collect: null } })).arrayBuffer()))['pass.json']));
    expect(noCollect.relevantDate).toBe('2099-11-12T19:00:00+03:00');
    expect(noCollect.eventTicket.secondaryFields.find((x: F) => x.key === 'collect')).toBeUndefined();
    // a miss, a lock and a bad body; an unconfigured site says so before reading anything
    const miss = await run({ ok: false, error: 'notfound' });
    expect(miss.status).toBe(404);
    expect(await miss.json()).toEqual({ ok: false, error: 'not found' });
    // a lock is said as one (429), not as a booking that does not exist (bug hunt 2026-11-11, fn2-1)
    const lock = await run({ ok: false, error: 'throttled' });
    expect(lock.status).toBe(429);
    expect(await lock.json()).toEqual({ ok: false, error: 'throttled' });
    expect((await run(found, { bookingNo: 'P-007' })).status).toBe(400);
    const n = asked.length;
    expect((await run(found, undefined, { SUPABASE_ANON_KEY: 'anon' })).status).toBe(501);
    expect(asked.length).toBe(n);
  });

  // A store order collected at the showroom (N02, the store build of 2026-11-18): the website's order page sends the
  // order's number and its own key; the pass is read through store_order_pass and says no price.
  test('a store order gets a pickup pass from store_order_pass: its MMO- code, the handover, the lines on the back, no price', async () => {
    const key = 'ab'.repeat(16);
    const found = {
      ok: true,
      pass: {
        no: 1042, status: 'ready', live: true, ready: true, name: 'Sara',
        slot: { day: '2026-11-21', from: '16:00', to: '16:20' },
        items: [{ name: 'DA54 MAX', variant: 'M · Black', qty: 1 }, { name: 'Varia RTL515', variant: null, qty: 2 }],
        // the answer's own code and path are never printed: the pass makes them from the number and the key
        code: 'MMO-1-zzzzzz', path: '/somewhere-else',
        showroom: { en: 'Thu Al-Nurayn St, Jeddah', ar: 'شارع ذي النورين، جدة' }, updated_at: '2026-11-18T10:00:00+00:00',
      },
    };
    const env = { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: PW, APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' };
    const asked: Record<string, unknown>[] = [];
    const post = await load('functions/api/wallet-pass.js', 'onRequestPost');
    const run = async (answer: unknown, storeOrder: Record<string, unknown> = { no: 1042, key, lang: 'ar' }, e: Record<string, string> = env) => {
      globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
        const url = String(u);
        if (url === 'https://db.test/rest/v1/rpc/store_order_pass') { asked.push(JSON.parse(String(init?.body))); return new Response(JSON.stringify(answer)); }
        if (url.includes('apple.com')) return new Response(wwdrDer);
        return new Response('', { status: 404 }); // nothing else is read: no bookings, no sessions, no shop
      }) as typeof fetch;
      return post({ request: new Request('https://site.test/api/wallet-pass', { method: 'POST', body: JSON.stringify({ storeOrder }) }), env: e });
    };
    const passOf = async (res: Response) => {
      const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
      return { files, j: JSON.parse(strFromU8(files['pass.json'])) };
    };
    type F = { key: string; label: string; value: string; attributedValue?: string };
    const field = (j: { generic: Record<string, F[]> }, sect: string, k: string) => j.generic[sect].find((x) => x.key === k);

    const res = await run(found);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/vnd.apple.pkpass');
    expect(res.headers.get('content-disposition')).toContain('order-MM-1042.pkpass');
    expect(asked[0]).toEqual({ p_no: 1042, p_track: key });
    const { files, j } = await passOf(res);
    // a plain pass with the MicroMobility mark, not a ride ticket with a ride's strip
    expect(j.generic).toBeTruthy();
    expect(j.eventTicket).toBeUndefined();
    expect(files['icon.png']).toBeTruthy();
    expect(files['strip.png']).toBeUndefined();
    expect(j.serialNumber).toBe('store-1042');
    expect(j.barcodes[0]).toMatchObject({ format: 'PKBarcodeFormatQR', message: 'MMO-1042-ababab', altText: 'MM-1042' });
    expect(j.barcode.message).toBe('MMO-1042-ababab');
    expect(field(j, 'headerFields', 'order')).toMatchObject({ label: 'ORDER', value: 'MM-1042' });
    expect(field(j, 'primaryFields', 'pickup')).toMatchObject({ label: 'PICKUP', value: 'Sat 21 Nov' });
    expect(field(j, 'secondaryFields', 'time')).toMatchObject({ label: 'TIME', value: '4:00 PM - 4:20 PM' });
    expect(field(j, 'secondaryFields', 'status')!.value).toBe('Ready to collect');
    expect(field(j, 'auxiliaryFields', 'showroom')!.value).toBe('Thu Al-Nurayn St, Jeddah');
    // surfaces at the handover, for its twenty minutes; live, so not void
    expect(j.relevantDate).toBe('2026-11-21T16:00:00+03:00');
    expect(j.relevantDates).toEqual([{ startDate: '2026-11-21T16:00:00+03:00', endDate: '2026-11-21T16:20:00+03:00' }]);
    expect(j.voided).toBeUndefined();
    // the back: the lines, the showroom in the language asked, the order's page and its "I'm here", the code
    expect(field(j, 'backFields', 'items')!.value).toBe('DA54 MAX · M · Black × 1\nVaria RTL515 × 2');
    expect(field(j, 'backFields', 'showroom_b')!.value).toBe('شارع ذي النورين، جدة');
    expect(field(j, 'backFields', 'page')).toMatchObject({ value: `https://micromobility.sa/store/order/1042?k=${key}` });
    expect(field(j, 'backFields', 'page')!.attributedValue).toContain(`href="https://micromobility.sa/store/order/1042?k=${key}"`);
    expect(field(j, 'backFields', 'here')!.value).toBe(`https://micromobility.sa/store/order/1042?k=${key}#arrive`);
    expect(field(j, 'backFields', 'ref')!.value).toBe('MMO-1042-ababab');
    const all = JSON.stringify(j);
    expect(all).not.toMatch(/\bSAR\b|TOTAL|price|zzzzzz|somewhere-else/i);

    // English asked: the English address; the staging site's links when the booking app names it
    const en = (await passOf(await run(found, { no: 1042, key, lang: 'en' }, { ...env, STORE_SITE_ORIGIN: 'https://staging.micromobility.sa/' }))).j;
    expect(field(en, 'backFields', 'showroom_b')!.value).toBe('Thu Al-Nurayn St, Jeddah');
    expect(field(en, 'backFields', 'page')!.value).toBe(`https://staging.micromobility.sa/store/order/1042?k=${key}`);
    const badOrigin = (await passOf(await run(found, { no: 1042, key }, { ...env, STORE_SITE_ORIGIN: 'javascript:alert(1)' }))).j;
    expect(field(badOrigin, 'backFields', 'page')!.value).toBe(`https://micromobility.sa/store/order/1042?k=${key}`);
    // no handover booked: where the order stands, no time, no date to surface on
    const noSlot = (await passOf(await run({ ok: true, pass: { ...found.pass, slot: null, status: 'preparing', ready: false } }))).j;
    expect(field(noSlot, 'primaryFields', 'pickup')!.value).toBe('Preparing');
    expect(field(noSlot, 'secondaryFields', 'time')).toBeUndefined();
    expect(noSlot.relevantDate).toBeUndefined();
    // a Ramadan evening's slot past midnight ends the next day
    const late = (await passOf(await run({ ok: true, pass: { ...found.pass, slot: { day: '2026-11-21', from: '23:40', to: '00:00' } } }))).j;
    expect(late.relevantDates).toEqual([{ startDate: '2026-11-21T23:40:00+03:00', endDate: '2026-11-22T00:00:00+03:00' }]);
    // an order no longer live is void and offers no "I'm here"
    const gone = (await passOf(await run({ ok: true, pass: { ...found.pass, status: 'cancelled', live: false, ready: false } }))).j;
    expect(gone.voided).toBe(true);
    expect(field(gone, 'backFields', 'here')).toBeUndefined();
    expect(field(gone, 'secondaryFields', 'status')!.value).toBe('Cancelled');

    // the outcomes the website relays: no such order, not a pickup, the database's lock, an answer for another order
    const miss = await run({ ok: false, error: 'not_found' });
    expect(miss.status).toBe(404);
    expect(await miss.json()).toEqual({ ok: false, error: 'not_found' });
    const ship = await run({ ok: false, error: 'not_pickup' });
    expect(ship.status).toBe(409);
    expect(await ship.json()).toEqual({ ok: false, error: 'not_pickup' });
    const lock = await run({ ok: false, error: 'throttled' });
    expect(lock.status).toBe(429);
    expect((await run({ ok: true, pass: { ...found.pass, no: 7 } })).status).toBe(404);
    // a bad number or key is refused before anything is read; an unconfigured site says so first
    const n = asked.length;
    expect((await run(found, { no: 1042, key: 'xyz' })).status).toBe(400);
    expect((await run(found, { no: -3, key })).status).toBe(400);
    expect((await run(found, { no: 1042, key }, { SUPABASE_ANON_KEY: 'anon' })).status).toBe(501);
    expect(asked.length).toBe(n);
  });

  // The security review of 2026-11-18 (L3): the website relays every shopper's pass from its one address, so only misses
  // are metered (here and in the database), and the database's meter is the visitor's: this function names its caller's
  // CF-Connecting-IP as x-mm-visitor-ip. Junk keys never lock out an order's own key.
  test('a store order pass names the visitor to the database, and junk keys never lock out the right one', async () => {
    const key = 'cd'.repeat(16), junk = 'ee'.repeat(16);
    const env = { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: PW, APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' };
    const found = { ok: true, pass: { no: 1043, status: 'preparing', live: true, ready: false, name: 'Omar', slot: null,
      items: [{ name: 'DA54 MAX', variant: 'M · Black', qty: 1 }], showroom: { en: 'Thu Al-Nurayn St, Jeddah' }, updated_at: '2026-11-18T10:00:00+00:00' } };
    const heads: Headers[] = [];
    const post = await load('functions/api/wallet-pass.js', 'onRequestPost');
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
      const url = String(u);
      if (url === 'https://db.test/rest/v1/rpc/store_order_pass') {
        heads.push(new Headers(init?.headers));
        return new Response(JSON.stringify(JSON.parse(String(init?.body)).p_track === key ? found : { ok: false, error: 'not_found' }));
      }
      if (url.includes('apple.com')) return new Response(wwdrDer);
      return new Response('', { status: 404 });
    }) as typeof fetch;
    const ask = (k: string, ip?: string) => post({ request: new Request('https://site.test/api/wallet-pass', {
      method: 'POST', headers: ip ? { 'cf-connecting-ip': ip } : {}, body: JSON.stringify({ storeOrder: { no: 1043, key: k } }) }), env });
    // ten misses from one address answer 404, the eleventh is a lock
    for (let i = 0; i < 10; i++) expect((await ask(junk, '203.0.113.9')).status).toBe(404);
    expect((await ask(junk, '203.0.113.9')).status).toBe(429);
    // the right key from that same address still gets its pass, and the database was told whose it is
    const ok = await ask(key, '203.0.113.9');
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('application/vnd.apple.pkpass');
    expect(heads.at(-1)!.get('x-mm-visitor-ip')).toBe('203.0.113.9');
    expect(heads.at(-1)!.get('apikey')).toBe('anon');
    // the database's own lock on this visitor is said as a lock, and a right key is still served
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
      const url = String(u);
      if (url === 'https://db.test/rest/v1/rpc/store_order_pass') {
        heads.push(new Headers(init?.headers));
        return new Response(JSON.stringify(JSON.parse(String(init?.body)).p_track === key ? found : { ok: false, error: 'throttled' }));
      }
      if (url.includes('apple.com')) return new Response(wwdrDer);
      return new Response('', { status: 404 });
    }) as typeof fetch;
    expect((await ask(junk, '198.51.100.20')).status).toBe(429);
    expect((await ask(key, '198.51.100.20')).status).toBe(200);
    // no address (a local run) or one that is not an address: nothing named
    expect((await ask(key)).status).toBe(200);
    expect(heads.at(-1)!.get('x-mm-visitor-ip')).toBeNull();
    expect((await ask(key, 'not an address')).status).toBe(200);
    expect(heads.at(-1)!.get('x-mm-visitor-ip')).toBeNull();
  });

  // Full review 2026-12-22: the kinds the pass did not know, the Friday Ride's riders' own bikes, the serial, the visitor.
  test('a test ride is its own pass, the Friday Ride hands out no bike, the race registration gets none, the serial is the first booking made', async () => {
    const comm = (k: string, x: Record<string, unknown> = {}) => ({ ...circuit, event_kind: 'community', ride_kind: k, needs_approval: false, ...x });
    const road = { ...booking, type_preference: 'Road' } as typeof booking;
    // a test ride is not drawn as the Saturday ride: no gathering, its own name, its end kept
    const tr = await pass(road, comm('testride', { bike_slots: JSON.stringify({ _time: '17:00 - 18:00' }) }));
    expect(tr.status).toBe(200);
    expect(tr.json.semantics.eventName).toBe('Test ride');
    expect(tr.json.eventTicket.headerFields.find((f: { key: string }) => f.key === 'time').label).toBe('STARTS');
    // the Friday Ride: riders, a ride, but no bike field and no bike wording
    const mate = { ...road, id: 'mate01', queue_num: 8, name: 'Mate' };
    const fr = await pass(road, comm('fri', { bike_slots: JSON.stringify({ _time: '05:30 - 06:00' }) }), PW, { rows: [mate], groupIds: [road.id, mate.id] });
    expect(fr.status).toBe(200);
    expect(fr.json.eventTicket.auxiliaryFields.find((f: { key: string }) => f.key === 'bike')).toBeUndefined();
    expect(fr.json.eventTicket.secondaryFields.find((f: { key: string }) => f.key === 'start').label).toBe('RIDE STARTS');
    expect(fr.json.eventTicket.backFields.find((f: { key: string }) => f.key === 'riders_list')).toMatchObject({ label: 'Riders', value: '#7 Rider\n#8 Mate' });
    expect(fr.json.eventTicket.backFields.find((f: { key: string }) => f.key === 'help').value).not.toMatch(/bike/i);
    // the kinds the app gives no pass
    for (const k of ['t100r', 'ktbus', 'arena', 'rm10k']) expect((await pass(road, comm(k))).status, k).toBe(409);
    // Victory Lap, the DEFE run and the blood donation have theirs (the owner, 2026-12-25): the athlete's race and division on
    // the front, the team's code on the back, and never "pay at the booth" for a race paid by transfer
    const vl = await pass({ ...road, price: 150, vl: { race: 'xd', div: 'op', team: 'VL-ABCD' } } as typeof booking, comm('vlap', { paid_ride: true }), PW);
    expect(vl.status).toBe(200);
    expect(vl.json.eventTicket.auxiliaryFields.find((f: { key: string }) => f.key === 'race')).toMatchObject({ label: 'YOUR RACE', value: 'Mixed Doubles \u00b7 Open' });
    expect(vl.json.eventTicket.backFields.find((f: { key: string }) => f.key === 'team')).toMatchObject({ value: 'VL-ABCD' });
    expect(vl.json.eventTicket.backFields.find((f: { key: string }) => f.key === 'pay')).toBeUndefined();
    for (const k of ['defe5k', 'blood']) expect((await pass(road, comm(k))).status, k).toBe(200);
    // the serial is the booking made first, not the lowest id
    const first = { ...road, id: 'zzz111', registered_at: '2099-01-01T08:00:00Z' }, later = { ...road, id: 'aaa222', registered_at: '2099-01-01T09:00:00Z' };
    expect((await pass(later as typeof booking, circuit, PW, { rows: [first as typeof booking] })).json.serialNumber).toBe('zzz111');
    // the art is stored in the zip as it is, and the pass still opens
    expect(tr.files!['icon.png'].length).toBeGreaterThan(0);
  });

  test('a Petromin pass names the visitor to the database', async () => {
    const env = { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: PW, APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' };
    const heads: Headers[] = [];
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
      if (String(u) === 'https://db.test/rest/v1/rpc/rider_lookup') { heads.push(new Headers(init?.headers)); return new Response(JSON.stringify({ ok: false, error: 'notfound' })); }
      return new Response('', { status: 404 });
    }) as typeof fetch;
    const post = await load('functions/api/wallet-pass.js', 'onRequestPost');
    const res = await post({ request: new Request('https://site.test/api/wallet-pass', { method: 'POST', headers: { 'cf-connecting-ip': '203.0.113.7' },
      body: JSON.stringify({ petromin: { bookingNo: 'P-1', phone: '0500000001' } }) }), env });
    expect(res.status).toBe(404);
    expect(heads[0].get('x-mm-visitor-ip')).toBe('203.0.113.7');
    expect(heads[0].get('x-mm-site-key')).toBeNull(); // no secret set: nothing more is sent
    await post({ request: new Request('https://site.test/api/wallet-pass', { method: 'POST', headers: { 'cf-connecting-ip': '203.0.113.8' },
      body: JSON.stringify({ petromin: { bookingNo: 'P-1', phone: '0500000001' } }) }), env: { ...env, MM_SITE_KEY: 'k'.repeat(32) } });
    expect(heads[1].get('x-mm-visitor-ip')).toBe('203.0.113.8');
    expect(heads[1].get('x-mm-site-key')).toBe('k'.repeat(32)); // the key the database believes the address beside
  });

  // The website relays every rider's pass from its one address: other riders' misses never refuse a right number
  // (full review 2026-12-25, wallet1-1).
  test('a right Petromin number gets its pass after ten misses from the same address', async () => {
    const env = { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: PW, APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' };
    const found = { ok: true, booking_no: 'P-007', company: 'Petrolube', name: 'Lead Rider', phone: '+966500000007', type: 'Road', checked_in: false, riders: [],
      session: { id: '2099-11-12-pm', title: "Petromin's Wednesdays", start: '2099-11-12T19:00:00+03:00', end: '2099-11-12T22:00:00+03:00', collect: '18:45', place: null } };
    let asked = 0;
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
      const url = String(u);
      if (url === 'https://db.test/rest/v1/rpc/rider_lookup') { asked++; return new Response(JSON.stringify(JSON.parse(String(init?.body)).p_booking_no === 'P-007' ? found : { ok: false, error: 'notfound' })); }
      if (url.includes('apple.com')) return new Response(wwdrDer);
      return new Response('', { status: 404 });
    }) as typeof fetch;
    const post = await load('functions/api/wallet-pass.js', 'onRequestPost');
    const ask = (bookingNo: string) => post({ request: new Request('https://site.test/api/wallet-pass', { method: 'POST', headers: { 'cf-connecting-ip': '203.0.113.55' },
      body: JSON.stringify({ petromin: { bookingNo, phone: '0500000007', sessionId: '2099-11-12-pm' } }) }), env });
    for (let i = 0; i < 10; i++) expect((await ask('P-999')).status).toBe(404);
    // the eleventh miss is told to wait; the right number is read and answered
    const late = await ask('P-999');
    expect(late.status).toBe(429);
    expect(await late.json()).toEqual({ ok: false, error: 'rate limited' });
    const right = await ask('P-007');
    expect(right.status).toBe(200);
    expect(right.headers.get('content-type')).toBe('application/vnd.apple.pkpass');
    expect(asked).toBe(12);
  });

  test('a signing failure tells the rider nothing about the certificate', async () => {
    const res = await pass(booking, circuit, 'wrong password');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ ok: false, error: 'sign failed' });
  });

  test('the signature is a detached CMS SignedData over manifest.json that the certificate verifies, carrying the WWDR one too', async () => {
    const W = await import('../scripts/wallet/sign.js' as string);
    globalThis.fetch = (async (u: string | URL | Request) => {
      const url = String(u);
      if (url.includes('/rpc/my_bookings')) return new Response(JSON.stringify([booking]));
      if (url.includes('/rpc/list_sessions')) return new Response(JSON.stringify([circuit]));
      return new Response(wwdrDer);
    }) as typeof fetch;
    const post = await load('functions/api/wallet-pass.js', 'onRequestPost');
    const res = await post({
      request: new Request('https://site.test/api/wallet-pass', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: booking.id }) }),
      env: { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: PW, APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
    });
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const manifest = JSON.parse(strFromU8(files['manifest.json']));
    for (const [name, sha] of Object.entries(manifest)) expect(await W.sha1hex(files[name])).toBe(sha); // every file is hashed
    const sig = files['signature'];
    const info = W.read(sig, 0), [ctOid, wrap] = W.kids(sig, info);
    expect(W.oidOf(sig, ctOid)).toBe('1.2.840.113549.1.7.2'); // signedData
    const sd = W.kids(sig, wrap)[0], [ver, algs, encap, certs, signers] = W.kids(sig, sd);
    expect(W.content(sig, ver)[0]).toBe(1);
    expect(W.oidOf(sig, W.kids(sig, W.kids(sig, algs)[0])[0])).toBe('2.16.840.1.101.3.4.2.1'); // sha256
    expect(W.kids(sig, encap)).toHaveLength(1); // detached: no eContent
    expect(W.kids(sig, certs)).toHaveLength(2); // the signer's certificate and the WWDR one
    const si = W.kids(sig, W.kids(sig, signers)[0]);
    const attrs = W.kids(sig, si[3]);
    const digestAttr = attrs.find((a: unknown) => W.oidOf(sig, W.kids(sig, a)[0]) === '1.2.840.113549.1.9.4');
    const carried = W.content(sig, W.kids(sig, W.kids(sig, digestAttr)[1])[0]); // Attribute { type, SET { OCTET STRING } }
    expect(W.hex(carried)).toBe(W.hex(await W.digest('SHA-256', files['manifest.json']))); // messageDigest is the manifest's
    // The RSA signature is over the attributes as a SET; the pass certificate's own key verifies it.
    const set = new Uint8Array(W.whole(sig, si[3])); set[0] = 0x31;
    const p12 = await W.openP12(new Uint8Array(Buffer.from(p12b64, 'base64')), PW);
    const tbs = W.kids(p12.cert, W.kids(p12.cert, W.read(p12.cert, 0))[0]);
    const spki = W.whole(p12.cert, tbs[tbs[0].tag === 0xa0 ? 6 : 5]);
    const pub = await crypto.subtle.importKey('spki', spki, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, pub, W.content(sig, si[5]), set)).toBe(true);
  });

  test('PEM credentials sign the same pass, and ?selftest checks them without a booking, naming the certificate only in the log', async () => {
    const env = { APPLE_PASS_CERT_PEM: readFileSync(resolve(FIX, 'test-pass-cert.pem'), 'utf8'), APPLE_PASS_KEY_PEM: readFileSync(resolve(FIX, 'test-pass-key.pem'), 'utf8'), APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' };
    globalThis.fetch = (async () => new Response(wwdrDer)) as typeof fetch;
    const get = await load('functions/api/wallet-pass.js', 'onRequestGet');
    const logged: string[] = [];
    const realLog = console.log;
    console.log = (...a: unknown[]) => { logged.push(a.map(String).join(' ')); };
    let res: Response;
    try { res = await get({ request: new Request('https://site.test/api/wallet-pass?selftest'), env }); } finally { console.log = realLog; }
    expect(res.status).toBe(200);
    // The answer is public: no signature, certificate or source in it since 2026-10-05; the log has them.
    expect(await res.json()).toEqual({ ok: true });
    expect(logged.join('\n')).toContain('"source":"pem"');
    expect(logged.join('\n')).toContain('Pass Type ID: pass.test.wallet');
    expect((await get({ request: new Request('https://site.test/api/wallet-pass'), env })).status).toBe(405); // a plain GET is not a pass
    const off = await get({ request: new Request('https://site.test/api/wallet-pass?selftest'), env: {} });
    expect(off.status).toBe(501); // unconfigured says so
  });
});

test.describe('the Google Wallet pass', () => {
  // A throwaway service-account key, made fresh for each run; the signature is checked with its
  // public half. In production the key comes from the JSON file Google Cloud downloads, pasted whole
  // as GOOGLE_WALLET_SA_JSON, or as its two fields.
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const EMAIL = 'wallet@mm-test.iam.gserviceaccount.com';
  const keyFile = JSON.stringify({ type: 'service_account', project_id: 'mm-test', private_key_id: 'k1', private_key: privateKey, client_email: EMAIL });
  const booking = { id: 'abcdef123456', session_id: 's1', session_date: '2026-09-23', session_day: 'Wednesday', queue_num: 7, name: 'Rider', status: 'waiting', approval: null as string | null, type_preference: 'Road' };
  const circuit = { id: 's1', event_kind: 'rental', ride_kind: null, bike_slots: JSON.stringify({ _time: '21:00 - 23:00' }), needs_approval: false };
  const realFetch = globalThis.fetch;
  test.afterEach(() => { globalThis.fetch = realFetch; });

  const part = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
  function verified(jwt: string) {
    const [h, p, sig] = jwt.split('.');
    const ok = createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publicKey, Buffer.from(sig, 'base64url'));
    return { ok, header: part(h), payload: part(p) };
  }
  // What the function logged comes back too: since 2026-10-05 the details are in the log, not the answer.
  async function selftest(env: Record<string, string>) {
    const get = await load('functions/api/google-wallet.js', 'onRequestGet');
    const logged: string[] = [];
    const real = { log: console.log, warn: console.warn, error: console.error };
    console.log = console.warn = console.error = (...a: unknown[]) => { logged.push(a.map(String).join(' ')); };
    try {
      const res = await get({ request: new Request('https://site.test/api/google-wallet?selftest'), env });
      return { status: res.status, body: await res.json(), logged: logged.join('\n') };
    } finally { Object.assign(console, real); }
  }

  test('?selftest signs with the whole key file, or with its two fields, escaped line breaks and all', async () => {
    const whole = await selftest({ GOOGLE_WALLET_ISSUER_ID: '3388000000000000001', GOOGLE_WALLET_SA_JSON: keyFile });
    expect(whole.status).toBe(200);
    expect(whole.body).toEqual({ ok: true }); // the issuer and the account go to the log, not the public answer (2026-10-05)
    expect(whole.logged).toContain(EMAIL);
    // the key as it reads inside the file: one line with \n in it, even with its quotes
    const escaped = JSON.stringify(privateKey);
    for (const pem of [privateKey, escaped, escaped.slice(1, -1)]) {
      const r = await selftest({ GOOGLE_WALLET_ISSUER_ID: '3388000000000000001', GOOGLE_WALLET_SA_EMAIL: EMAIL, GOOGLE_WALLET_SA_KEY_PEM: pem });
      expect(r.body).toEqual({ ok: true });
      expect(r.logged).toContain(EMAIL);
    }
  });

  test('?selftest logs what is missing, never naming it in the answer, and a broken key says so without the key', async () => {
    const none = await selftest({});
    expect(none.status).toBe(501);
    expect(none.body).toEqual({ ok: false, skipped: 'google wallet not configured' });
    expect(none.logged).toContain('GOOGLE_WALLET_ISSUER_ID; GOOGLE_WALLET_SA_JSON (or GOOGLE_WALLET_SA_EMAIL + GOOGLE_WALLET_SA_KEY_PEM)');
    const noIssuer = await selftest({ GOOGLE_WALLET_SA_JSON: keyFile });
    expect(JSON.stringify(noIssuer.body)).not.toContain('GOOGLE_WALLET');
    expect(noIssuer.logged).toContain('missing GOOGLE_WALLET_ISSUER_ID');
    const notAFile = await selftest({ GOOGLE_WALLET_ISSUER_ID: '1', GOOGLE_WALLET_SA_JSON: 'not json' });
    expect(notAFile.logged).toContain('GOOGLE_WALLET_SA_JSON (client_email and private_key)');
    const bad = await selftest({ GOOGLE_WALLET_ISSUER_ID: '1', GOOGLE_WALLET_SA_EMAIL: EMAIL, GOOGLE_WALLET_SA_KEY_PEM: '-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----' });
    expect(bad.status).toBe(500);
    expect(bad.body).toEqual({ ok: false, error: 'sign failed' });
  });

  test('a booking becomes a signed save link carrying its ticket', async () => {
    globalThis.fetch = (async (u: string | URL | Request) => {
      const url = String(u);
      if (url.includes('/rpc/my_bookings')) return new Response(JSON.stringify([booking, { ...booking, id: 'mate01', queue_num: 8, name: 'Mate' }]));
      if (url.includes('/rpc/list_sessions')) return new Response(JSON.stringify([circuit]));
      return new Response('', { status: 404 });
    }) as typeof fetch;
    const post = await load('functions/api/google-wallet.js', 'onRequestPost');
    const res = await post({
      request: new Request('https://site.test/api/google-wallet', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: booking.id, groupIds: [booking.id, 'mate01'] }) }),
      env: { GOOGLE_WALLET_ISSUER_ID: '3388000000000000001', GOOGLE_WALLET_SA_JSON: keyFile, SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
    });
    expect(res.status).toBe(200);
    const { url } = await res.json();
    expect(url).toMatch(/^https:\/\/pay\.google\.com\/gp\/v\/save\//);
    const jwt = verified(url.split('/save/')[1]);
    expect(jwt.ok).toBe(true);
    expect(jwt.header).toMatchObject({ alg: 'RS256', typ: 'JWT' });
    expect(jwt.payload).toMatchObject({ iss: EMAIL, aud: 'google', typ: 'savetowallet', origins: ['https://site.test'] });
    // an event ticket since 2026-12-09: the session is the class, the booking the object, in the circuit's navy
    const obj = jwt.payload.payload.eventTicketObjects[0];
    const cls = jwt.payload.payload.eventTicketClasses[0];
    expect(obj.id).toBe('3388000000000000001.mm_abcdef123456');
    expect(obj.classId).toBe(cls.id);
    expect(cls.id).toMatch(/^3388000000000000001\.mm_s_/);
    expect(obj.barcode).toMatchObject({ type: 'QR_CODE', value: 'MMC-7-abcdef', alternateText: 'MMC-7-abcdef' });
    expect(obj.reservationInfo).toEqual({ confirmationCode: 'MMC-7-abcdef' });
    expect(obj.textModulesData.find((m: { id: string }) => m.id === 'riders')).toMatchObject({ header: 'Riders', body: 'Rider, Mate' });
    expect(cls.logo.sourceUri.uri).toBe('https://site.test/logo.png');
    expect(obj.hexBackgroundColor).toBe('#06346F');
  });

  async function gpass(b: typeof booking, sess: Record<string, unknown> | null, google?: (url: string, init?: RequestInit) => Response | null) {
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
      const url = String(u);
      if (url.includes('/rpc/my_bookings')) return new Response(JSON.stringify([b]));
      if (url.includes('/rpc/list_sessions')) return new Response(JSON.stringify(sess ? [sess] : []));
      const g = google ? google(url, init) : null;
      return g || new Response('', { status: 404 });
    }) as typeof fetch;
    const post = await load('functions/api/google-wallet.js', 'onRequestPost');
    const res = await post({
      request: new Request('https://site.test/api/google-wallet', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: b.id }) }),
      env: { GOOGLE_WALLET_ISSUER_ID: '3388000000000000001', GOOGLE_WALLET_SA_JSON: keyFile, SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
    });
    const body = await res.json();
    const pl = body.url ? verified(body.url.split('/save/')[1]).payload.payload : null;
    return { status: res.status, obj: pl ? pl.eventTicketObjects[0] : null, cls: pl && pl.eventTicketClasses ? pl.eventTicketClasses[0] : null }; // no class in the link once Google holds both (the link carries the object's id alone)
  }

  test('a ride staff approve: approved AND published, as the Apple pass and the app hold it', async () => {
    const sat = { ...circuit, event_kind: 'community', ride_kind: null, needs_approval: true, hide_queue: false, bike_slots: JSON.stringify({ _time: '05:30 - 06:00' }) };
    expect((await gpass({ ...booking, approval: 'pending' }, sat)).status).toBe(409);
    expect((await gpass({ ...booking, approval: 'approved' }, { ...sat, hide_queue: true })).status).toBe(409);
    const ok = await gpass({ ...booking, approval: 'approved' }, sat);
    expect(ok.status).toBe(200);
    expect(ok.obj.barcode.value).toBe('MMC-abcdef');
    // a gathering ride is live from its gathering and runs out at the end of its day
    expect(ok.obj.validTimeInterval).toEqual({ start: { date: '2026-09-23T05:30:00+03:00' }, end: { date: '2026-09-23T23:59:00+03:00' } });
  });

  test('a session that is not a bike ride names no rider and no bike (the owner, 2026-10-18)', async () => {
    const road = { ...booking, name: 'Sara', type_preference: 'Road' } as typeof booking;
    for (const [kind, header, name] of [['swim', 'Participant', 'Swim session'], ['event', 'Participant', 'Event'], ['defe5k', 'Runner', 'DEFE 5KM Run'], ['vlap', 'Athlete', 'Victory Lap']]) {
      const { status, obj, cls } = await gpass(road, { ...circuit, event_kind: 'community', ride_kind: kind, needs_approval: false });
      expect(status, kind).toBe(200);
      expect(obj.textModulesData.find((m: { id: string }) => m.id === 'riders').header, kind).toBe(header);
      expect(obj.textModulesData.find((m: { id: string }) => m.id === 'bikes'), kind).toBeUndefined();
      expect(cls.eventName.defaultValue.value, kind).toBe(name);
      expect(JSON.stringify(obj.textModulesData.map((m: { header: string }) => m.header)), kind).not.toMatch(/rider|bike/i);
    }
    const sat = await gpass(road, { ...circuit, event_kind: 'community', ride_kind: 'saturday', needs_approval: false });
    expect(sat.obj.textModulesData.find((m: { id: string }) => m.id === 'bikes')).toMatchObject({ header: 'Bike', body: 'Road' });
  });

  test('the pass runs out when the ride ends, and a booking that is over is not a live ticket', async () => {
    const live = await gpass(booking, { ...circuit, bike_slots: JSON.stringify({ _time: '21:00 - 00:30' }) });
    expect(live.obj.state).toBe('ACTIVE');
    expect(live.obj.validTimeInterval).toEqual({ start: { date: '2026-09-23T21:00:00+03:00' }, end: { date: '2026-09-24T00:30:00+03:00' } });
    // the Farm House Night's clock is arrival, then dinner: the pass lasts the night, not until dinner (bug hunt 2026-11-18)
    const farm = await gpass(booking, { ...circuit, event_kind: 'community', ride_kind: 'farm', bike_slots: JSON.stringify({ _time: '16:30 - 20:30' }) });
    expect(farm.obj.validTimeInterval).toEqual({ start: { date: '2026-09-23T16:30:00+03:00' }, end: { date: '2026-09-23T23:59:00+03:00' } });
    expect((await gpass({ ...booking, status: 'cancelled' }, circuit)).obj.state).toBe('INACTIVE');
    expect((await gpass({ ...booking, status: 'noshow' }, circuit)).obj.state).toBe('INACTIVE');
    expect((await gpass({ ...booking, status: 'done' }, circuit)).obj.state).toBe('COMPLETED');
  });

  test('a pass saved before is brought up to date in Google too, and a slow or failing Google never costs the link', async () => {
    const calls: { url: string; method?: string; body?: string; auth?: string }[] = [];
    const google = (url: string, init?: RequestInit) => {
      if (url.startsWith('https://oauth2.googleapis.com/token')) { calls.push({ url, body: String(init?.body) }); return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 })); }
      if (url.startsWith('https://walletobjects.googleapis.com/')) { calls.push({ url, method: init?.method, body: String(init?.body), auth: (init?.headers as Record<string, string>).Authorization }); return new Response('{}'); }
      return null;
    };
    const r = await gpass({ ...booking, status: 'cancelled' }, circuit, google);
    expect(r.status).toBe(200);
    const put = calls.find((c) => c.method === 'PUT' && c.url.includes('/eventTicketObject/'));
    expect(put?.url).toBe('https://walletobjects.googleapis.com/walletobjects/v1/eventTicketObject/3388000000000000001.mm_abcdef123456');
    // the session's class too: a moved or retimed session reaches a saved pass
    expect(calls.some((c) => c.method === 'PUT' && c.url.includes('/eventTicketClass/3388000000000000001.mm_s_'))).toBe(true);
    expect(put?.auth).toBe('Bearer tok');
    expect(JSON.parse(put!.body!).state).toBe('INACTIVE');
    expect(r.obj).toEqual({ id: '3388000000000000001.mm_abcdef123456' }); // Google holds both: the link names the object only
    const grant = new URLSearchParams(calls[0].body);
    expect(grant.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    expect(verified(grant.get('assertion')!).payload).toMatchObject({ iss: EMAIL, aud: 'https://oauth2.googleapis.com/token', scope: 'https://www.googleapis.com/auth/wallet_object.issuer' });
    // Google refusing the update still hands the rider the save link
    const down = await gpass(booking, circuit, (url) => (url.includes('googleapis.com') ? new Response('', { status: 500 }) : null));
    expect(down.status).toBe(200);
    expect(down.cls.id).toContain('.mm_s_'); // and carries the class and the object whole, as before
  });

  test('a class Google has not got is created, and then the link carries the object\'s id alone', async () => {
    const calls: { url: string; method?: string }[] = [];
    const made = new Set<string>();
    const google = (url: string, init?: RequestInit) => {
      if (url.startsWith('https://oauth2.googleapis.com/token')) return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }));
      if (url.startsWith('https://walletobjects.googleapis.com/')) {
        calls.push({ url, method: init?.method });
        if (init?.method === 'POST') { made.add(url); return new Response('{}'); }
        return new Response('', { status: 404 }); // never saved
      }
      return null;
    };
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
      const url = String(u);
      if (url.includes('/rpc/my_bookings')) return new Response(JSON.stringify([booking]));
      if (url.includes('/rpc/list_sessions')) return new Response(JSON.stringify([circuit]));
      return google(url, init) || new Response('', { status: 404 });
    }) as typeof fetch;
    const post = await load('functions/api/google-wallet.js', 'onRequestPost');
    const res = await post({
      request: new Request('https://site.test/api/google-wallet', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: booking.id }) }),
      env: { GOOGLE_WALLET_ISSUER_ID: '3388000000000000001', GOOGLE_WALLET_SA_JSON: keyFile, SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
    });
    const { url } = await res.json();
    expect([...made].sort()).toEqual(['https://walletobjects.googleapis.com/walletobjects/v1/eventTicketClass', 'https://walletobjects.googleapis.com/walletobjects/v1/eventTicketObject']);
    const pl = verified(url.split('/save/')[1]).payload.payload;
    expect(pl).toEqual({ eventTicketObjects: [{ id: '3388000000000000001.mm_abcdef123456' }] });
    expect(url.length).toBeLessThan(1800);
  });

  test('the session\'s class is the same whoever taps: English first with every language beside it', async () => {
    const sat = { ...circuit, event_kind: 'community', ride_kind: 'saturday', needs_approval: false, location: 'JCC', route_slug: 'north-loop' };
    const gp = async (lang: string) => {
      globalThis.fetch = (async (u: string | URL | Request) => {
        const url = String(u);
        if (url.includes('/rpc/my_bookings')) return new Response(JSON.stringify([booking]));
        if (url.includes('/rpc/list_sessions')) return new Response(JSON.stringify([sat]));
        return new Response('', { status: 404 });
      }) as typeof fetch;
      const post = await load('functions/api/google-wallet.js', 'onRequestPost');
      const res = await post({
        request: new Request('https://site.test/api/google-wallet', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: booking.id, lang }) }),
        env: { GOOGLE_WALLET_ISSUER_ID: '3388000000000000001', GOOGLE_WALLET_SA_JSON: keyFile, SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
      });
      return verified((await res.json()).url.split('/save/')[1]).payload.payload;
    };
    const en = await gp('en'), ar = await gp('ar');
    expect(ar.eventTicketClasses[0]).toEqual(en.eventTicketClasses[0]);
    expect(ar.eventTicketClasses[0].venue.name.defaultValue).toEqual({ language: 'en', value: 'Jeddah Corniche Circuit' });
    expect(ar.eventTicketClasses[0].venue.name.translatedValues).toContainEqual({ language: 'ar', value: 'حلبة كورنيش جدة' });
    // the rider's own object stays in their language; the route's slug is not printed (the Apple pass has no route either)
    expect(ar.eventTicketObjects[0].textModulesData.find((m: { id: string }) => m.id === 'when').localizedHeader.defaultValue.language).toBe('ar');
    expect(ar.eventTicketObjects[0].textModulesData.find((m: { id: string }) => m.id === 'route')).toBeUndefined();
  });

  test('no pass for the kinds the app gives none; a test ride is itself, not the Saturday ride', async () => {
    for (const kind of ['t100r', 'arena', 'ktbus', 'rm10k']) {
      expect((await gpass(booking, { ...circuit, event_kind: 'community', ride_kind: kind, needs_approval: false })).status, kind).toBe(409);
    }
    const vl = await gpass({ ...booking, vl: { race: 'md', div: 'el', team: 'VL-ABCD' } } as typeof booking, { ...circuit, event_kind: 'community', ride_kind: 'vlap', needs_approval: false });
    const mod = (id: string) => vl.obj.textModulesData.find((m: { id: string }) => m.id === id);
    expect([mod('race').body, mod('team').body]).toEqual(['Men\u2019s Doubles \u00b7 Elite', 'VL-ABCD']);
    const tr = await gpass(booking, { ...circuit, event_kind: 'community', ride_kind: 'testride', needs_approval: false });
    expect(tr.status).toBe(200);
    expect(tr.cls.eventName.defaultValue.value).toBe('Test ride');
    expect(tr.obj.hexBackgroundColor).toBe('#3F3F46');
  });
});

test.describe('the CSP report endpoint', () => {
  const realFetch = globalThis.fetch;
  test.afterEach(() => { globalThis.fetch = realFetch; });
  // As a browser sends a report to the page's own host: Sec-Fetch-Site same-origin (2026-10-05: the
  // endpoint hears nothing else).
  const report = (r: Record<string, string>) => new Request('https://site.test/api/csp-report', { method: 'POST', headers: { 'content-type': 'application/csp-report', 'sec-fetch-site': 'same-origin', 'cf-connecting-ip': String(Math.random()) }, body: JSON.stringify({ 'csp-report': { 'document-uri': 'https://site.test/', ...r } }) });

  test('pings for the page\'s own violations, never for what an extension or an in-app browser injects', async () => {
    const pings: string[] = [];
    globalThis.fetch = (async (_u: unknown, init?: RequestInit) => { pings.push(JSON.parse(String(init?.body)).content); return new Response('{}'); }) as typeof fetch;
    const post = await load('functions/api/csp-report.js', 'onRequestPost');
    const env = { DISCORD_WEBHOOK: 'https://discord.test/hook' };
    for (const r of [
      { 'effective-directive': 'script-src-elem', 'blocked-uri': 'https://connect.facebook.net/en_US/pcm.js', 'source-file': 'https://site.test/' },
      { 'effective-directive': 'script-src-elem', 'blocked-uri': 'https://connect.facebook.net/en_US/promo.v2.js', 'source-file': 'iabjs' },
      { 'effective-directive': 'style-src-attr', 'blocked-uri': 'inline', 'source-file': 'chrome-extension://abc/content.js' },
    ]) expect((await post({ request: report(r), env })).status).toBe(204);
    expect(pings).toEqual([]);
    await post({ request: report({ 'effective-directive': 'style-src-attr', 'blocked-uri': 'inline', 'script-sample': 'color:red' }), env });
    expect(pings).toHaveLength(1);
    expect(pings[0]).toContain('style-src-attr blocked inline sample: color:red');
  });
});

test.describe('the contact card endpoint', () => {
  // An iPhone opens a vCard in Contacts only when the site serves it (functions/api/contact.js);
  // the staff page posts the card it built and gets the same bytes back as text/vcard.
  const card = 'BEGIN:VCARD\r\nVERSION:3.0\r\nN:Rashid;Amal Al;;;\r\nFN:Amal Al Rashid\r\nTEL;TYPE=CELL:+966500000001\r\nEND:VCARD';
  const post = async (fields: Record<string, string>, headers: Record<string, string> = { 'sec-fetch-site': 'same-origin' }) => {
    const onRequestPost = await load('functions/api/contact.js', 'onRequestPost');
    return onRequestPost({
      request: new Request('https://site.test/api/contact', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers },
        body: new URLSearchParams(fields),
      }),
    });
  };

  test('hands the card back inline as text/vcard, the shape Safari opens as a contact', async () => {
    const res = await post({ vcf: card, name: 'Amal Al Rashid' });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/vcard; charset=utf-8');
    expect(res.headers.get('content-disposition')).toMatch(/^inline; filename="Amal Al Rashid\.vcf"; filename\*=UTF-8''Amal%20Al%20Rashid\.vcf$/);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await res.text()).toBe(card);
  });

  test('an Arabic name is kept in filename*, with a plain stand-in for filename', async () => {
    const res = await post({ vcf: card, name: 'أمل الراشد' });
    const cd = res.headers.get('content-disposition') || '';
    expect(cd).toContain('filename="contact.vcf"');
    expect(cd).toContain("filename*=UTF-8''" + encodeURIComponent('أمل الراشد') + '.vcf');
  });

  test('answers only the site’s own pages', async () => {
    expect((await post({ vcf: card }, { 'sec-fetch-site': 'cross-site', origin: 'https://evil.test' })).status).toBe(403);
    expect((await post({ vcf: card }, {})).status).toBe(403);
    // Safari before Sec-Fetch-Site still sends Origin on a form POST.
    expect((await post({ vcf: card }, { origin: 'https://site.test' })).status).toBe(200);
  });

  test('refuses anything that is not a vCard, or too big to be one', async () => {
    expect((await post({ vcf: '<html><script>alert(1)</script></html>' })).status).toBe(400);
    expect((await post({ vcf: 'BEGIN:VCARD\r\nFN:' + 'x'.repeat(40000) + '\r\nEND:VCARD' })).status).toBe(400);
    expect((await post({})).status).toBe(400);
  });
});

test.describe('@staff:security the push sender', () => {
  const realFetch = globalThis.fetch;
  test.afterEach(() => { globalThis.fetch = realFetch; });

  test('sends only to the browsers\' own push services, and keeps the payload small and on this site', async () => {
    // A throwaway VAPID key and a subscriber key pair, made with WebCrypto as a browser would.
    const vapid = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
    const priv = Buffer.from(await crypto.subtle.exportKey('pkcs8', vapid.privateKey)).toString('base64url');
    const pub = Buffer.from(await crypto.subtle.exportKey('raw', vapid.publicKey)).toString('base64url');
    const sub = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const p256dh = Buffer.from(await crypto.subtle.exportKey('raw', sub.publicKey)).toString('base64url');
    const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
    const endpoints = ['https://fcm.googleapis.com/fcm/send/abc', 'https://web.push.apple.com/QXyz', 'https://evil.example/hook', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://10.0.0.1/x'];
    const hits: string[] = [];
    const audit: string[] = [];
    const subsUrls: string[] = [];
    let used = 0;
    let mayEdit = 'true';
    let prefs = '[]';
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
      const url = String(u);
      if (url.includes('/rpc/_staff_mod')) { expect(JSON.parse(String(init?.body))).toEqual({ p_mod: 'queue', p_edit: true }); return new Response(mayEdit); }
      if (url.includes('/rpc/is_staff')) throw new Error('is_staff lets in the view-only roles');
      if (url.includes('/rest/v1/push_prefs')) return new Response(prefs);
      if (url.includes('/auth/v1/user')) return new Response(JSON.stringify({ id: '0f8fad5b-d9cb-469f-a165-70867728950e' }));
      if (url.includes('/rest/v1/staff_actions') && init?.method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': `*/${used}` } });
      if (url.includes('/rest/v1/staff_actions')) { audit.push(String(init?.body || '')); used++; return new Response(null, { status: 201 }); }
      if (url.includes('/rest/v1/push_subscriptions')) { if (!init?.method || init.method === 'GET') subsUrls.push(url); return new Response(JSON.stringify(endpoints.map((endpoint) => ({ endpoint, p256dh, auth })))); } // a PATCH is a browser's outcome (fail_count)
      hits.push(url);
      return new Response('', { status: 201 });
    }) as typeof fetch;
    const post = await load('functions/api/push-send.js', 'onRequestPost');
    const send = async (extra: Record<string, unknown>) => {
      hits.length = 0;
      const res = await post({
        request: new Request('https://site.test/api/push-send', { method: 'POST', body: JSON.stringify({ staffToken: 'st', customerId: 'c1', title: 'Hi', message: 'Your turn', ...extra }) }),
        env: { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, SUPABASE_SERVICE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
      });
      return res.json();
    };
    const r = await send({ url: '/my-bookings', tag: 'booking-q1' });
    expect(r).toMatchObject({ ok: true, sent: 2, total: 6 });
    expect(hits.sort()).toEqual(['https://fcm.googleapis.com/fcm/send/abc', 'https://web.push.apple.com/QXyz']);
    // a long address or a tag of any length cannot push the payload past one record
    const big = await send({ url: '/' + 'x'.repeat(5000), tag: 'y'.repeat(5000) });
    expect(big.sent).toBe(2);
    // every send is on record in staff_actions, under the sending account
    expect(audit).toHaveLength(2);
    expect(JSON.parse(audit[0])).toMatchObject({ user_id: '0f8fad5b-d9cb-469f-a165-70867728950e', view: 'push' });
    expect(JSON.parse(audit[0]).action).toMatch(/^push: Hi -> c1/);
    // thirty sends in ten minutes per account, counted from those rows
    used = 30;
    expect(await send({ url: '/' })).toMatchObject({ ok: false, error: 'rate limited' });
    expect(hits).toEqual([]);
    used = 0;
    // a browser that failed three times is skipped, as the database's own pushes skip it
    expect(subsUrls.every((x) => x.includes('fail_count=lt.3'))).toBe(true);
    // a rider who switched "My rides" off is not sent one, and nothing is put on record (bug hunt 2026-11-18)
    prefs = JSON.stringify([{ rides: false }]);
    audit.length = 0;
    expect(await send({ url: '/' })).toMatchObject({ ok: true, sent: 0, reason: 'rides off' });
    expect(hits).toEqual([]);
    expect(audit).toEqual([]);
    prefs = JSON.stringify([{ rides: true }]);
    expect((await send({ url: '/' })).sent).toBe(2);
    // an account that may not change bookings (the view-only Owner, the Door scanner) sends nothing
    mayEdit = 'false';
    audit.length = 0;
    expect(await send({ url: '/' })).toMatchObject({ ok: false, error: 'not staff' });
    expect(hits).toEqual([]);
    expect(audit).toEqual([]);
  });

  test('{drain: true} sends what the database queued, once, and drops what waited three days', async () => {
    const vapid = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
    const priv = Buffer.from(await crypto.subtle.exportKey('pkcs8', vapid.privateKey)).toString('base64url');
    const pub = Buffer.from(await crypto.subtle.exportKey('raw', vapid.publicKey)).toString('base64url');
    const sub = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const p256dh = Buffer.from(await crypto.subtle.exportKey('raw', sub.publicKey)).toString('base64url');
    const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
    const outbox = [
      { id: 1, customer_id: 'c1', tag: 'ref-c9', title: 'MicroMobility', body: 'Your free ride is ready.', url: '/', created_at: new Date().toISOString() },
      { id: 2, customer_id: 'c2', tag: 'ref-exp-rf-1', title: 'MicroMobility', body: 'Old', url: '/', created_at: new Date(Date.now() - 4 * 864e5).toISOString() },
      { id: 3, customer_id: 'c3', tag: 'ref-bonus', title: 'MicroMobility', body: 'Taken by another drain', url: '/', created_at: new Date().toISOString() },
    ];
    const patches: { id: string; body: Record<string, unknown> }[] = [];
    const pushed: string[] = [];
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
      const url = String(u);
      if (url.includes('/rest/v1/push_outbox') && (!init || !init.method || init.method === 'GET')) return new Response(JSON.stringify(outbox));
      if (url.includes('/rest/v1/push_outbox') && init?.method === 'PATCH') {
        const id = new URL(url).searchParams.get('id')!.replace('eq.', '');
        patches.push({ id, body: JSON.parse(String(init.body)) });
        return new Response(JSON.stringify(id === '3' ? [] : [{ id }]), { status: 200 });
      }
      if (url.includes('/rest/v1/push_subscriptions')) return new Response(JSON.stringify([{ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh, auth }]));
      if (url.includes('/rpc/is_staff') || url.includes('/rpc/_staff_mod') || url.includes('/auth/v1/user') || url.includes('staff_actions')) throw new Error('no staff check on a drain');
      pushed.push(url);
      return new Response('', { status: 201 });
    }) as typeof fetch;
    const post = await load('functions/api/push-send.js', 'onRequestPost');
    const res = await post({
      request: new Request('https://site.test/api/push-send', { method: 'POST', body: JSON.stringify({ drain: true }) }),
      env: { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, SUPABASE_SERVICE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
    });
    expect(await res.json()).toMatchObject({ ok: true, drained: 2, sent: 1 }); // the rows this drain handled: the one claimed elsewhere is not counted (2026-11-10)
    expect(pushed).toEqual(['https://fcm.googleapis.com/fcm/send/abc']); // the fresh one only; the old one and the one claimed elsewhere are not sent
    expect(patches.filter((p) => p.body.result !== 'sending')).toEqual([{ id: '1', body: { result: 'sent 1/1' } }, { id: '2', body: { result: 'stale' } }]);
    // not configured: nothing is read or sent
    const off = await post({ request: new Request('https://site.test/api/push-send', { method: 'POST', body: JSON.stringify({ drain: true }) }), env: {} });
    expect(await off.json()).toMatchObject({ ok: false, skipped: 'not configured' });
  });

  test('{drain: true} gives a row back when a push service is busy, counts a browser that refuses, and asks for the key when one is set', async () => {
    const vapid = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
    const priv = Buffer.from(await crypto.subtle.exportKey('pkcs8', vapid.privateKey)).toString('base64url');
    const pub = Buffer.from(await crypto.subtle.exportKey('raw', vapid.publicKey)).toString('base64url');
    const sub = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const p256dh = Buffer.from(await crypto.subtle.exportKey('raw', sub.publicKey)).toString('base64url');
    const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
    const outbox = [
      { id: 1, customer_id: 'c1', tag: 't1', title: 'MicroMobility', body: 'Busy', url: '/', created_at: new Date().toISOString() },
      { id: 2, customer_id: 'c2', tag: 't2', title: 'MicroMobility', body: 'Refused', url: '/', created_at: new Date().toISOString() },
    ];
    const patches: { url: string; body: Record<string, unknown> }[] = [];
    const subReads: string[] = [];
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
      const url = decodeURIComponent(String(u));
      if (url.includes('/rest/v1/push_outbox') && (!init || !init.method || init.method === 'GET')) return new Response(JSON.stringify(outbox));
      if (init?.method === 'PATCH') { patches.push({ url, body: JSON.parse(String(init.body)) }); return new Response(JSON.stringify([{ id: 1 }]), { status: 200 }); }
      if (url.includes('/rest/v1/push_subscriptions')) {
        subReads.push(url);
        return new Response(JSON.stringify([{ endpoint: url.includes('c1') ? 'https://fcm.googleapis.com/fcm/send/busy' : 'https://fcm.googleapis.com/fcm/send/refuses', p256dh, auth, fail_count: 1 }]));
      }
      if (url.endsWith('/busy')) return new Response('', { status: 503 });
      if (url.endsWith('/refuses')) return new Response('', { status: 403 });
      return new Response('', { status: 201 });
    }) as typeof fetch;
    const post = await load('functions/api/push-send.js', 'onRequestPost');
    const env = { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, SUPABASE_SERVICE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' };
    const res = await post({ request: new Request('https://site.test/api/push-send', { method: 'POST', body: JSON.stringify({ drain: true }) }), env });
    expect(await res.json()).toMatchObject({ ok: true, drained: 1, sent: 0 });
    expect(subReads.every((x) => x.includes('fail_count=lt.3'))).toBe(true);
    const outboxPatches = patches.filter((p) => p.url.includes('push_outbox') && p.body.result !== 'sending');
    expect(outboxPatches.find((p) => p.url.includes('id=eq.1'))!.body).toEqual({ sent_at: null, result: null }); // given back
    expect(outboxPatches.find((p) => p.url.includes('id=eq.2'))!.body).toEqual({ result: 'sent 0/1' });
    const strikes = patches.filter((p) => p.url.includes('push_subscriptions'));
    expect(strikes).toHaveLength(1); // the busy service counts nothing against its browser
    expect(strikes[0].url).toContain('endpoint=eq.https://fcm.googleapis.com/fcm/send/refuses');
    expect(strikes[0].url).toContain('fail_count=eq.1');
    expect(strikes[0].body).toEqual({ fail_count: 2 });
    // with PUSH_DRAIN_KEY set, a drain without it is refused before anything is read
    patches.length = 0;
    const keyed = { ...env, PUSH_DRAIN_KEY: 'k-123' };
    const no = await post({ request: new Request('https://site.test/api/push-send', { method: 'POST', body: JSON.stringify({ drain: true }) }), env: keyed });
    expect(no.status).toBe(403);
    expect(patches).toEqual([]);
    const yes = await post({ request: new Request('https://site.test/api/push-send', { method: 'POST', headers: { 'x-drain-key': 'k-123' }, body: JSON.stringify({ drain: true }) }), env: keyed });
    expect(yes.status).toBe(200);
  });

  // Review 2026-12-25: with a push service down for a whole pass, the row that no longer fitted the budget was stamped
  // 'sent 0/0' and lost, as nothing before it had counted as done; and a browser with broken keys was retried for days.
  test('{drain: true} never stamps a row it had no room to send, and a browser with broken keys is a refusal, not a busy service', async () => {
    const vapid = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
    const priv = Buffer.from(await crypto.subtle.exportKey('pkcs8', vapid.privateKey)).toString('base64url');
    const pub = Buffer.from(await crypto.subtle.exportKey('raw', vapid.publicKey)).toString('base64url');
    const sub = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const good = Buffer.from(await crypto.subtle.exportKey('raw', sub.publicKey)).toString('base64url');
    const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
    const env = { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, SUPABASE_SERVICE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' };
    const drain = async (n: number, p256dh: string, taken = 0, browsers = 1) => {
      const outbox = Array.from({ length: n }, (_, i) => ({ id: i + 1, customer_id: `c${i + 1}`, tag: 't', title: 'MicroMobility', body: 'Hello', url: '/', created_at: new Date().toISOString() }));
      const rows: { id: number; body: Record<string, unknown> }[] = [], strikes: unknown[] = [];
      let asks = 0, sends = 0;
      globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
        asks++;
        const url = decodeURIComponent(String(u));
        if (url.includes('/rest/v1/push_outbox')) {
          if (init?.method !== 'PATCH') return new Response(JSON.stringify(outbox));
          const id = Number(new URL(url).searchParams.get('id')!.replace('eq.', '')), body = JSON.parse(String(init.body));
          if (body.result === 'sending' && id <= taken) return new Response('[]');
          rows.push({ id, body });
          return new Response(JSON.stringify([{ id }]));
        }
        if (url.includes('/rest/v1/push_subscriptions')) {
          if (init?.method === 'PATCH') { strikes.push(JSON.parse(String(init.body))); return new Response(null, { status: 204 }); }
          return new Response(JSON.stringify(Array.from({ length: browsers }, (_, i) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${i}`, p256dh, auth, fail_count: 0 }))));
        }
        sends++;
        return new Response('', { status: 503 });
      }) as typeof fetch;
      const post = await load('functions/api/push-send.js', 'onRequestPost');
      const res = await post({ request: new Request('https://site.test/api/push-send', { method: 'POST', body: JSON.stringify({ drain: true }) }), env });
      expect(await res.json()).toMatchObject({ ok: true, sent: 0 });
      expect(asks).toBeLessThanOrEqual(50);
      return { rows, strikes, sends, last: (id: number) => rows.filter((r) => r.id === id).at(-1)!.body };
    };
    // every service busy: each row that was claimed is given back, none is stamped
    const busy = await drain(15, good);
    expect(busy.rows.filter((r) => /^sent/.test(String(r.body.result)))).toEqual([]);
    for (const id of new Set(busy.rows.map((r) => r.id))) expect(busy.last(id), `row ${id}`).toEqual({ sent_at: null, result: null });
    expect(busy.strikes).toEqual([]);
    // rows another drain has taken use the budget too: a rider of 21 browsers after them waits whole
    const after = await drain(9, good, 8, 21);
    expect(after.sends).toBe(0);
    expect(after.last(9)).toEqual({ sent_at: null, result: null });
    // the first row of a call always goes, with every browser
    expect((await drain(1, good, 0, 21)).sends).toBe(21);
    // keys no push can be encrypted to: the row is finished and the browser counts a strike
    const bad = await drain(1, 'A'.repeat(87));
    expect(bad.sends).toBe(0);
    expect(bad.last(1)).toEqual({ result: 'sent 0/1' });
    expect(bad.strikes).toEqual([{ fail_count: 1 }]);
  });

  test('a notification leads only to a page on this site, sent as its path', async () => {
    const src = readFileSync(resolve(__dirname, '../functions/api/push-send.js'), 'utf8');
    const body = src.slice(src.indexOf('function safeUrl('), src.indexOf('// The push services browsers subscribe with.'));
    const safeUrl = new Function(body + '; return safeUrl;')() as (u: string, o: string) => string;
    const o = 'https://site.test';
    expect(safeUrl('/my-bookings?x=1#t', o)).toBe('/my-bookings?x=1#t');
    expect(safeUrl('https://site.test/account', o)).toBe('/account');
    expect(safeUrl('./', o)).toBe('/');
    expect(safeUrl('', o)).toBe('./');
    expect(safeUrl('https://evil.test/x', o)).toBe('./');
    expect(safeUrl('//evil.test/x', o)).toBe('./');
    expect(safeUrl('/\\evil.test', o)).toBe('./');
    expect(safeUrl('http://site.test/x', o)).toBe('./');
    expect(safeUrl('javascript:alert(1)', o)).toBe('./');
    expect(safeUrl('/x', 'http://site.test')).toBe('./'); // never over plain http
    // a path that starts with two slashes is one slash: resolved, it was another host (bug hunt 2026-11-18)
    expect(safeUrl('/.//evil.test/login', o)).toBe('/evil.test/login');
    expect(safeUrl('https://site.test//evil.test', o)).toBe('/evil.test');
    expect(new URL(safeUrl('/.//evil.test/login', o), o + '/').origin).toBe(o);
  });
});

test.describe('the Instagram follower counts', () => {
  const realFetch = globalThis.fetch;
  test.afterEach(() => { globalThis.fetch = realFetch; });

  test('a failed lookup is tried again within hours; only an account Instagram will not describe waits the month', async () => {
    const hours = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
    const rows = [
      { customer_id: 'err7h', handle: 'err7h', status: 'error', tried_at: hours(7) },
      { customer_id: 'err1h', handle: 'err1h', status: 'error', tried_at: hours(1) },
      { customer_id: 'una10d', handle: 'una10d', status: 'unavailable', tried_at: hours(240) },
      { customer_id: 'ok3d', handle: 'ok3d', status: 'ok', followers: 5, tried_at: hours(72) },
    ];
    const looked: string[] = [];
    globalThis.fetch = (async (u: string | URL | Request) => {
      const url = decodeURIComponent(String(u));
      if (url.includes('/rpc/is_staff')) return new Response('true');
      if (url.includes('customer_ig_followers?select=tried_at')) return new Response('[]'); // no pass ran lately
      if (url.includes('/rest/v1/customers?')) return new Response(JSON.stringify(rows.map((r) => ({ id: r.customer_id, instagram: r.handle }))));
      if (url.includes('customer_ig_followers?select=customer_id')) return new Response(JSON.stringify(rows));
      const m = url.match(/business_discovery\.username\(([^)]+)\)/);
      if (m) { looked.push(m[1]); return new Response(JSON.stringify({ business_discovery: { followers_count: 10 } })); }
      return new Response('[{}]');
    }) as typeof fetch;
    const post = await load('functions/api/ig-followers.js', 'onRequestPost');
    const res = await post({
      request: new Request('https://site.test/api/ig-followers', { method: 'POST', body: JSON.stringify({ staffToken: 'st', stale: true }) }),
      env: { IG_GRAPH_TOKEN: 'tok', IG_USER_ID: '1', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
    });
    expect(res.status).toBe(200);
    expect(looked).toEqual(['err7h']);
  });

  test('a miss never writes back the row the pass read: a number staff typed meanwhile stands', async () => {
    const rows = [{ customer_id: 'same1', handle: 'same1', status: 'error', followers: 120, source: 'staff', tried_at: new Date(Date.now() - 7 * 36e5).toISOString() }];
    const writes: { url: string; method?: string; prefer?: string; body: Record<string, unknown> }[] = [];
    globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
      const url = decodeURIComponent(String(u));
      if (url.includes('/rpc/is_staff')) return new Response('true');
      if (url.includes('customer_ig_followers?select=tried_at')) return new Response('[]');
      if (url.includes('/rest/v1/customers?')) return new Response(JSON.stringify([{ id: 'same1', socials: { instagram: 'same1' } }, { id: 'new1', socials: { instagram: 'new1' } }]));
      if (url.includes('customer_ig_followers?select=')) return new Response(JSON.stringify(rows)); // the due-rule columns (fn2-4), then the rows whole
      if (url.includes('business_discovery')) return new Response(JSON.stringify({ error: { code: 110 } }), { status: 400 });
      writes.push({ url, method: init?.method, prefer: (init?.headers as Record<string, string>).Prefer, body: JSON.parse(String(init?.body)) });
      return new Response('[]');
    }) as typeof fetch;
    const post = await load('functions/api/ig-followers.js', 'onRequestPost');
    const res = await post({
      request: new Request('https://site.test/api/ig-followers', { method: 'POST', body: JSON.stringify({ staffToken: 'st', stale: true }) }),
      env: { IG_GRAPH_TOKEN: 'tok', IG_USER_ID: '1', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' },
    });
    expect(res.status).toBe(200);
    const byNew = writes.find((w) => w.body.customer_id === 'new1')!;
    expect(byNew.method).toBe('POST');
    expect(byNew.prefer).toContain('resolution=ignore-duplicates'); // a row staff made meanwhile wins
    const bySame = writes.find((w) => w.method === 'PATCH')!;
    expect(bySame.url).toContain('customer_ig_followers?customer_id=eq.same1&handle=eq.same1');
    expect(bySame.body).toEqual({ status: 'unavailable', tried_at: expect.any(String) }); // the count is not written
  });
});
