import { test, expect } from '@playwright/test';
import { freshModule } from './helpers/fresh-module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { unzipSync, strFromU8 } from 'fflate';
import { appSrc } from './helpers/app-src';

// The Wallet pass round of 2026-12-09 (the Bookings report, items 25 and 27-34): the right place on every pass, the pass in
// the rider's language (lproj strings for all sixteen), the start beside the date, the reference under the code, the
// semantics, the donor's blood type off the front, one serial per rider per session, the events' own art, the KAUST and
// store details, and the Google pass as an event ticket in its event's colours and the rider's language.
type Fn = (ctx: { request: Request; env?: Record<string, string> }) => Promise<Response>;
type F = { key: string; label: string; value: unknown; attributedValue?: string };
const FIX = resolve(__dirname, 'fixtures', 'wallet');
const p12b64 = readFileSync(resolve(FIX, 'test-pass.p12')).toString('base64');
const wwdrDer = new Uint8Array(readFileSync(resolve(FIX, 'test-ca.der')));
const ENV = { APPLE_PASS_P12_BASE64: p12b64, APPLE_PASS_P12_PASSWORD: 'secret123', APPLE_PASS_TYPE_ID: 'pass.test', APPLE_TEAM_ID: 'TEAM', SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' };
const booking = { id: 'bbbbbb000002', session_id: 's1', session_date: '2026-12-12', session_day: 'Saturday', queue_num: 7, name: 'Sara', status: 'waiting', approval: null as string | null, price: 50, type_preference: 'Road' };
const circuit = { id: 's1', event_kind: 'rental', ride_kind: null as string | null, bike_slots: JSON.stringify({ _time: '21:00 - 23:00' }), meet_url: null as string | null, needs_approval: false, hide_queue: false };
const comm = (k: string, x: Record<string, unknown> = {}) => ({ ...circuit, event_kind: 'community', ride_kind: k, needs_approval: false, ...x });
const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });
const utf16 = (u: Uint8Array) => Buffer.from(u.slice(2)).toString('utf16le');
const NON_WESTERN_DIGITS = /[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF]/;

let post: Fn | null = null;
async function apple(b: typeof booking, sess: Record<string, unknown> | null, extra: { rows?: unknown[]; groupIds?: string[]; lang?: string; body?: Record<string, unknown> } = {}) {
  globalThis.fetch = (async (u: string | URL | Request) => {
    const url = String(u);
    if (url.includes('/rpc/my_bookings')) {
      // filtered as PostgREST filters it, or a pass that asked for too little would pass here (review 2026-12-25)
      const q = new URL(url).searchParams, ids = /^in\.\((.*)\)$/.exec(q.get('id') || ''), sid = q.get('session_id');
      const all = [b, ...(extra.rows || [])] as { id: string; session_id: string }[];
      return new Response(JSON.stringify(all.filter((r) => (!ids || ids[1].split(',').includes(r.id)) && (!sid || sid === `eq.${r.session_id}`))));
    }
    if (url.includes('/rpc/list_sessions')) return new Response(JSON.stringify(sess ? [sess] : []));
    if (url.includes('/rpc/customer_blood_type')) return new Response(JSON.stringify('O+'));
    if (url.includes('apple.com')) return new Response(wwdrDer);
    return new Response('', { status: 404 });
  }) as typeof fetch;
  post ??= (await freshModule('functions/api/wallet-pass.js')).onRequestPost as Fn;
  const res = await post({ request: new Request('https://site.test/api/wallet-pass', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: b.id, ...(extra.groupIds ? { groupIds: extra.groupIds } : {}), ...(extra.lang ? { lang: extra.lang } : {}), ...(extra.body || {}) }) }), env: ENV });
  expect(res.status).toBe(200);
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  const json = JSON.parse(strFromU8(files['pass.json']));
  const t = json.eventTicket || json.generic;
  const f = (set: string, k: string) => (t[set] as F[]).find((x) => x.key === k);
  return { json, files, t, f };
}

test.describe('@wallet the Apple pass, 2026-12-09', () => {
  test.beforeEach(() => { post = null; });

  test('every pass ships pass.strings in all sixteen languages; en.lproj carries the rider’s app language; Western digits', async () => {
    const { files } = await apple(booking, circuit, { lang: 'ar' });
    for (const d of ['en', 'ar', 'ur', 'hi', 'bn', 'ne', 'fil', 'tl', 'fr', 'es', 'pt', 'ms', 'de', 'id', 'ja', 'ru', 'zh-Hans']) expect(files[`${d}.lproj/pass.strings`], d).toBeTruthy();
    const ar = utf16(files['ar.lproj/pass.strings']);
    expect(files['ar.lproj/pass.strings'].slice(0, 2)).toEqual(new Uint8Array([0xff, 0xfe]));
    expect(ar).toContain('"QUEUE" = "الدور";');
    expect(ar).toContain('"Sat 12 Dec" = ');
    // an iPhone set to English shows the rider's own choice
    expect(utf16(files['en.lproj/pass.strings'])).toBe(ar);
    // a rider in English: en.lproj says nothing, the phone's language picks the rest
    const en = await apple(booking, circuit, { lang: 'en' });
    expect(utf16(en.files['en.lproj/pass.strings']).trim()).toBe('');
    expect(utf16(en.files['fr.lproj/pass.strings'])).toContain('"BIKE COLLECTION" = "RETRAIT DU VÉLO";');
    for (const d of ['ar', 'ur', 'hi', 'bn', 'ne', 'fil', 'fr', 'es', 'pt', 'ms', 'de', 'id', 'ja', 'ru', 'zh-Hans']) {
      const s = utf16(en.files[`${d}.lproj/pass.strings`]);
      expect(s, d).not.toMatch(NON_WESTERN_DIGITS);
    }
    // every label on the pass is a word the table carries in all sixteen languages
    const I = await import('../scripts/wallet/pass-i18n.js' as string);
    for (const set of ['headerFields', 'primaryFields', 'secondaryFields', 'auxiliaryFields', 'backFields']) {
      for (const x of en.t[set] as F[]) expect(I.trKnown(x.label), x.label).toBe(true);
    }
  });

  test('the header carries the start beside the date; the back says the day in words on the 12-hour clock', async () => {
    const sat = await apple({ ...booking, approval: 'approved' }, comm('saturday', { needs_approval: true, bike_slots: JSON.stringify({ _time: '06:00 - 06:30' }) }));
    // a ride that gathers: the header says when to turn up, the front when it starts, each once
    expect(sat.t.headerFields.map((x: F) => [x.label, x.value])).toEqual([['DATE', 'Sat 12 Dec'], ['GATHERING', '6:00 AM']]);
    expect(sat.f('secondaryFields', 'start')).toMatchObject({ label: 'RIDE STARTS', value: '6:30 AM' });
    // no time twice on the front, on any kind
    const front = (p: { t: Record<string, F[]> }) => ['headerFields', 'primaryFields', 'secondaryFields', 'auxiliaryFields'].flatMap((k) => p.t[k].map((x) => String(x.value))).filter((v) => /\d:\d\d/.test(v));
    expect(new Set(front(sat)).size).toBe(front(sat).length);
    const jcc = await apple(booking, circuit);
    expect(jcc.t.headerFields.map((x: F) => [x.label, x.value])).toEqual([['DATE', 'Sat 12 Dec'], ['STARTS', '9:00 PM']]);
    expect(new Set(front(jcc)).size).toBe(front(jcc).length);
    for (const k of ['swim', 'yoga', 'paint', 'event', 'defe5k', 'vlap', 'runher', 'farm', 'blood', 'ktri']) {
      const p = await apple({ ...booking, type_preference: 'None', tri_race: 'oly' } as typeof booking, comm(k, { bike_slots: JSON.stringify({ _time: '06:00 - 08:00' }) }));
      expect(new Set(front(p)).size, k).toBe(front(p).length);
    }
    expect(sat.f('backFields', 'when')!.value).toBe('Saturday 12 December 2026 · 6:30 AM');
    expect(sat.f('backFields', 'collect_b')!.value).toBe('From 6:00 AM · the ride leaves at 6:30 AM');
    const all = JSON.stringify(sat.t.backFields);
    expect(all).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(all).not.toMatch(/\b0\d:\d\d\b/);
  });

  test('the barcode text is the booking reference, and the semantics carry sport, the reference and the total', async () => {
    const { json } = await apple(booking, circuit);
    expect(json.barcodes[0]).toMatchObject({ message: 'MMC-7-bbbbbb', altText: 'MMC-7-bbbbbb' });
    expect(json.organizationName).toBe('MicroMobility');
    expect(json.semantics).toMatchObject({ eventType: 'PKEventTypeSports', confirmationNumber: 'MMC-7-bbbbbb', totalPrice: { amount: '50', currencyCode: 'SAR' }, venueName: 'Jeddah Corniche Circuit' });
    expect(json.groupingIdentifier).toBe('mm-s1');
    const paint = await apple({ ...booking, type_preference: 'None' }, comm('paint', { location: 'Red Mug Caffe', bike_slots: JSON.stringify({ _time: '15:00 - 18:00' }) }));
    expect(paint.json.semantics.eventType).toBe('PKEventTypeGeneric');
  });

  test('the right place on every pass: no circuit for a place the pass cannot know', async () => {
    // the pool with no place: no venue, no pin, no directions, nothing for Siri to file under the circuit
    const pool = await apple({ ...booking, type_preference: 'None' }, comm('swim', { bike_slots: JSON.stringify({ _time: '18:00 - 19:30' }) }));
    expect(pool.json.locations).toBeUndefined();
    expect(pool.json.semantics.venueName).toBeUndefined();
    expect(pool.f('backFields', 'venue')).toBeUndefined();
    expect(pool.f('backFields', 'directions')).toBeUndefined();
    // Run for Her at the Yacht Club: the Yacht Club, and no circuit link
    const run = await apple({ ...booking, type_preference: 'None', run_km: 5 } as typeof booking, comm('runher', { bike_slots: JSON.stringify({ _time: '06:00 - 06:30' }) }));
    expect(run.f('backFields', 'venue')!.value).toBe('Jeddah Yacht Club');
    expect(run.f('backFields', 'directions')).toBeUndefined();
    // an event with its own link: that link, never the circuit's
    const ev = await apple({ ...booking, type_preference: 'None' }, comm('event', { location: 'JYC', meet_url: 'https://maps.app.goo.gl/own', bike_slots: JSON.stringify({ _time: '19:00 - 21:00' }) }));
    expect(ev.f('backFields', 'directions')!.value).toBe('https://maps.app.goo.gl/own');
    expect(ev.f('backFields', 'venue')!.value).toBe('Jeddah Yacht Club');
    // a point staff placed on the map: its name and a map at it
    const pt = await apple({ ...booking }, comm('saturday', { meet_lat: 21.5, meet_lng: 39.2, meet_name: 'Corniche Cafe', bike_slots: JSON.stringify({ _time: '06:00 - 06:30' }) }));
    expect(pt.f('backFields', 'venue')!.value).toBe('Corniche Cafe');
    expect(pt.f('backFields', 'directions')!.value).toContain('ll=21.5,39.2');
  });

  test('a donor’s blood type is on the back only', async () => {
    const d = await apple({ ...booking, type_preference: 'None', blood_role: 'donor' } as typeof booking, comm('blood', { bike_slots: JSON.stringify({ _time: '17:00 - 23:00' }) }));
    const front = JSON.stringify([d.t.headerFields, d.t.primaryFields, d.t.secondaryFields, d.t.auxiliaryFields]);
    expect(front).not.toContain('O+');
    expect(d.f('backFields', 'blood_type')!.value).toBe('O+');
  });

  test('one serial per rider per session: a party whose first rider is cancelled replaces its pass', async () => {
    const a = { ...booking, id: 'aaaaaa000001' }, b2 = { ...booking, id: 'cccccc000003', queue_num: 8, name: 'Mate' };
    const both = await apple(a, circuit, { rows: [b2], groupIds: [a.id, b2.id] });
    const later = await apple(b2, circuit, { rows: [{ ...a, status: 'cancelled' }], groupIds: [b2.id] });
    expect(both.json.serialNumber).toBe('aaaaaa000001');
    expect(later.json.serialNumber).toBe(both.json.serialNumber);
  });

  test('the Victory Lap, the DEFE run and the Farm House wear their own art; text stays off busy art', async () => {
    const P = await import('../scripts/wallet/pass-images.js' as string);
    const b64 = (u: Uint8Array) => Buffer.from(u).toString('base64');
    for (const [k, imgs] of [['vlap', P.VLAP_IMAGES], ['defe5k', P.DEFE5K_IMAGES], ['farm', P.FARM_IMAGES]] as const) {
      const r = await apple({ ...booking, type_preference: 'None' }, comm(k, { bike_slots: JSON.stringify({ _time: '18:00 - 19:00' }) }));
      expect(b64(r.files['strip@2x.png']), k).toBe(imgs['strip@2x.png']);
      expect(b64(r.files['logo@2x.png']), k).toBe(imgs['logo@2x.png']);
      expect(r.t.primaryFields, k).toHaveLength(1);
    }
    expect(P.VLAP_IMAGES['strip@2x.png']).not.toBe(P.RIDE_IMAGES.event['strip@2x.png']);
  });

  test('the KAUST Triathlon: its race start on the 12-hour clock, no past dates, an athlete number', async () => {
    const k = await apple({ ...booking, type_preference: 'Road', tri_race: 'oly', price: 0 } as typeof booking, comm('ktri', { bike_slots: JSON.stringify({ _time: '05:30 - 11:00' }) }));
    // the race's own start, in the header (said once)
    expect(k.f('headerFields', 'time')).toMatchObject({ label: 'STARTS', value: '6:30 AM' });
    expect(k.f('secondaryFields', 'start')).toBeUndefined();
    expect(k.f('primaryFields', 'queue')!.label).toBe('ATHLETE NO.');
    expect(String(k.f('backFields', 'ktri')!.value)).not.toMatch(/Dec|Wed 2|Thursday 3/);
    expect(k.f('backFields', 'venue')!.value).toBe('KAUST Urban Beach');
  });
});

test.describe('@wallet the Petromin and store passes, 2026-12-09', () => {
  test.beforeEach(() => { post = null; });
  async function petromin(answer: Record<string, unknown>) {
    globalThis.fetch = (async (u: string | URL | Request) => {
      const url = String(u);
      if (url.includes('/rpc/petromin_invite_lookup') || url.includes('/rpc/rider_lookup')) return new Response(JSON.stringify(answer));
      if (url.includes('apple.com')) return new Response(wwdrDer);
      return new Response('', { status: 404 });
    }) as typeof fetch;
    post ??= (await freshModule('functions/api/wallet-pass.js')).onRequestPost as Fn;
    const res = await post({ request: new Request('https://site.test/api/wallet-pass', { method: 'POST', body: JSON.stringify({ petromin: { bookingNo: String(answer.booking_no), phone: '0500000000', lang: 'ar' } }) }), env: ENV });
    expect(res.status).toBe(200);
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    return { json: JSON.parse(strFromU8(files['pass.json'])), files };
  }
  const session = { id: 'pm1', title: 'Petromin Night', start: '2026-12-16T19:00:00+03:00', end: '2026-12-16T21:00:00+03:00', collect: '18:30' };
  test('the Petromin pass carries Petromin’s mark, voids when its booking is called off, and speaks Arabic', async () => {
    const P = await import('../scripts/wallet/pass-images.js' as string);
    const live = await petromin({ ok: true, booking_no: 'P-014', name: 'Faisal', company: 'Petromin', riders: [], type: 'Road', session });
    expect(Buffer.from(live.files['logo@2x.png']).toString('base64')).toBe(P.PETROMIN_IMAGES['logo@2x.png']);
    expect(P.PETROMIN_IMAGES['logo@2x.png']).not.toBe(P.PASS_IMAGES['logo@2x.png']);
    expect(live.json.voided).toBeUndefined();
    expect(live.json.organizationName).toBe('MicroMobility');
    expect(utf16(live.files['en.lproj/pass.strings'])).toContain('"BOOKING NO." = "رقم الحجز";');
    const gone = await petromin({ ok: true, booking_no: 'I-012', ref: 'MMC-12-abcdef', status: 'cancelled', name: 'Guest', company: 'Petromin', riders: [], session });
    expect(gone.json.voided).toBe(true);
  });

  test('a store pickup pass leaves the stack once its pickup day is over', async () => {
    const key = 'a'.repeat(32);
    globalThis.fetch = (async (u: string | URL | Request) => {
      const url = String(u);
      if (url.includes('/rpc/store_order_pass')) return new Response(JSON.stringify({ ok: true, pass: { no: 77, status: 'ready', live: true, ready: true, slot: { day: '2026-12-11', from: '17:00', to: '17:20' }, items: [], showroom: { en: 'Showroom' } } }));
      if (url.includes('apple.com')) return new Response(wwdrDer);
      return new Response('', { status: 404 });
    }) as typeof fetch;
    post ??= (await freshModule('functions/api/wallet-pass.js')).onRequestPost as Fn;
    const res = await post({ request: new Request('https://site.test/api/wallet-pass', { method: 'POST', body: JSON.stringify({ storeOrder: { no: 77, key, lang: 'en' } }) }), env: ENV });
    const j = JSON.parse(strFromU8(unzipSync(new Uint8Array(await res.arrayBuffer()))['pass.json']));
    expect(j.expirationDate).toBe('2026-12-11T23:59:00+03:00');
  });
});

test.describe('@wallet the Google pass, 2026-12-09', () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const keyFile = JSON.stringify({ type: 'service_account', private_key: privateKey, client_email: 'wallet@mm-test.iam.gserviceaccount.com' });
  async function google(b: typeof booking, sess: Record<string, unknown>, lang?: string) {
    globalThis.fetch = (async (u: string | URL | Request) => {
      const url = String(u);
      if (url.includes('/rpc/my_bookings')) return new Response(JSON.stringify([b]));
      if (url.includes('/rpc/list_sessions')) return new Response(JSON.stringify([sess]));
      return new Response('', { status: 404 });
    }) as typeof fetch;
    const gpost = (await freshModule('functions/api/google-wallet.js')).onRequestPost as Fn;
    const res = await gpost({ request: new Request('https://site.test/api/google-wallet', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: b.id, ...(lang ? { lang } : {}) }) }), env: { GOOGLE_WALLET_ISSUER_ID: '3388000000000000001', GOOGLE_WALLET_SA_JSON: keyFile, SUPABASE_ANON_KEY: 'anon', SUPABASE_URL: 'https://db.test' } });
    expect(res.status).toBe(200);
    const { url } = await res.json();
    return JSON.parse(Buffer.from(url.split('/save/')[1].split('.')[1], 'base64url').toString('utf8')).payload;
  }
  test('an event ticket in its event’s colours and the rider’s language, on the 12-hour clock', async () => {
    const p = await google(booking, comm('yoga', { title: 'Hatha Yoga', location: 'JYC', bike_slots: JSON.stringify({ _time: '17:00 - 18:15' }) }), 'ar');
    const cls = p.eventTicketClasses[0], obj = p.eventTicketObjects[0];
    expect(obj.hexBackgroundColor).toBe('#7E3F98'); // yoga's plum since 2026-12-10
    expect(cls.dateTime.start).toBe('2026-12-12T17:00:00+03:00');
    expect(cls.venue.name.defaultValue).toEqual({ language: 'en', value: 'Jeddah Yacht Club' }); // the class is every rider's: English first (full review 2026-12-22)
    expect(cls.venue.name.translatedValues).toContainEqual({ language: 'ar', value: 'نادي جدة لليخوت' });
    const when = obj.textModulesData.find((m: { id: string }) => m.id === 'when');
    expect(when.localizedBody.defaultValue.language).toBe('ar');
    expect(when.body).not.toMatch(NON_WESTERN_DIGITS);
    expect(when.body).toContain('5:00');
    const langs = when.localizedBody.translatedValues.map((x: { language: string }) => x.language);
    expect(langs).toContain('fil');
    expect(langs).not.toContain('en'); // an English phone keeps the rider's choice
    const en = await google(booking, circuit);
    expect(en.eventTicketObjects[0].textModulesData.find((m: { id: string }) => m.id === 'when').body).toBe('Saturday 12 December 2026 · 9:00 PM - 11:00 PM');
    expect(en.eventTicketObjects[0].hexBackgroundColor).toBe('#06346F');
  });
});

test('@wallet the app sends the rider’s language with both wallet requests', () => {
  const src = appSrc();
  expect(src).toContain("body:JSON.stringify({customerId:c.id,token:c.session_token,bookingId,groupIds,addons,lang:(S&&S.lang)||'en'})");
  expect(src).toContain("body:JSON.stringify({customerId:c.id,token:c.session_token,bookingId,groupIds,lang:(S&&S.lang)||'en'})");
});

test.describe('@wallet the kinds the app gives no pass, and the test ride (full review 2026-12-22)', () => {
  test.beforeEach(() => { post = null; });

  test('the T100 registration, the Arena Heros race, the KAUST transport and the Build Up Race get no pass; a test ride is drawn as itself', async () => {
    for (const k of ['t100r', 'arena', 'ktbus', 'rm10k']) {
      globalThis.fetch = (async (u: string | URL | Request) => {
        const url = String(u);
        if (url.includes('/rpc/my_bookings')) return new Response(JSON.stringify([booking]));
        if (url.includes('/rpc/list_sessions')) return new Response(JSON.stringify([comm(k)]));
        return new Response('', { status: 404 });
      }) as typeof fetch;
      post ??= (await freshModule('functions/api/wallet-pass.js')).onRequestPost as Fn;
      const res = await post({ request: new Request('https://site.test/api/wallet-pass', { method: 'POST', body: JSON.stringify({ customerId: 'c1', token: 't', bookingId: booking.id }) }), env: ENV });
      expect(res.status, k).toBe(409);
    }
    const tr = await apple(booking, comm('testride', { bike_slots: JSON.stringify({ _time: '16:00 - 17:00' }) }));
    expect(tr.json.backgroundColor).toBe('rgb(194,65,12)');
    expect(JSON.stringify(tr.json)).not.toContain('Saturday Social Ride');
  });
});
