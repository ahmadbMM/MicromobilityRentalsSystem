// A booking's calendar file, served (2026-11-10, the Bookings page research). An iPhone or iPad opens a real
// text/calendar answer with Add to Calendar; a file built inside the page did nothing in a Home Screen web app.
//
// The booking app posts a form (downloadBookingICS in app.src.html): the rider's id and session token, the booking,
// and the event's words in the rider's language. The words come from the page because the page is what speaks ten
// languages; what makes them safe to serve from this address is the check below: the token must be the rider's and
// the booking theirs and still standing (my_bookings), and its day must be the event's day. Nobody can have this
// address hand out text they wrote unless they are signed in as the rider it is about.
//
// The event's UID is the booking's, so adding it again changes the event a calendar already holds instead of
// copying it, and SEQUENCE grows with each export. _icsBody in app.src.html writes the same lines for the file the
// page saves itself: keep the two in step.
//
// The same address, asked with GET and a key, is the rider's own calendar address (onRequestGet, further down): every
// booking they still hold, one event each, written by the same lines.
//
// And posted with o=<session>, a date's booking opening (openingIcs, further down; "Remind me when booking opens",
// 2026-11-19): no account, and every word written here from the database's row.

// A legacy key is a token and goes in Authorization too; a publishable or secret key (sb_...) goes in apikey alone (2026-12-26).
const keyAuth = (k) => (String(k).startsWith('eyJ') ? { Authorization: `Bearer ${k}` } : {});
const LIVE = new Set(['waiting', 'waitlist', 'active']);
const STAMP = /^\d{8}(?:T\d{6}Z)?$/; // a moment in UTC, or a day: the AlUla trip is whole days
const PT = /^-?\d{1,2}(\.\d{1,17})?,-?\d{1,3}(\.\d{1,17})?$/; // a point on the map, "lat,lng"
const JCC_PT = '21.624565,39.106812'; // the circuit's booth: the app's own pin (_BOOTH_PINS.JCC, src/js/ticket-calendar.js)
// The link in a booking's entry opens that ticket, at its "I'm coming / Can't come" (_stcSeek in app.src.html).
const ticketUrl = (origin, b) => `${origin}/my-bookings?tk=${encodeURIComponent(b)}`;
// When a booking's entry rings (2026-12-25; _icsAlarms in app.src.html keeps the same rule): a start before 10:00 in Riyadh at
// 20:00 the evening before, first in the file as some calendars keep only the first, and one hour before; any other two
// hours before. Once that 20:00 has passed, the hour alone.
export function rideAlarms(startMs, nowMs) {
  const min = Math.floor((startMs + 3 * 36e5) / 6e4) % 1440;
  if (min >= 600) return ['-PT2H'];
  const m = min + 240, h = Math.floor(m / 60);
  return [...(nowMs < startMs - m * 6e4 ? [`-PT${h}H${m % 60 ? `${m % 60}M` : ''}`] : []), '-PT1H'];
}

// Every upstream ask has a time limit (full review 2026-12-22): a slow service ends as an error answer, not a hang.
const fetchT = (url, init) => fetch(url, { ...init, signal: globalThis.AbortSignal.timeout(8000) });

export async function onRequestPost(context) {
  const { request, env } = context;
  let form;
  try { form = await request.formData(); } catch { return text('Bad request', 400); }
  if (form.has('o')) return openingIcs(request, env, form);
  const f = (k, max) => String(form.get(k) || '').slice(0, max);
  const c = f('c', 64), k = f('k', 256), b = f('b', 64);
  const st = f('st', 16), en = f('en', 16);
  if (!c || !k || !/^[\w-]{1,64}$/.test(b) || !STAMP.test(st) || !STAMP.test(en) || st.length !== en.length || en <= st) return text('Bad request', 400);

  const SUPA = env.SUPABASE_URL || 'https://qpffkzmsfyilicwcsszz.supabase.co';
  const ANON = env.SUPABASE_ANON_KEY;
  if (!ANON) return text('Not configured', 501);
  let rows;
  try {
    const r = await fetchT(`${SUPA}/rest/v1/rpc/my_bookings?id=eq.${encodeURIComponent(b)}`, { // this booking only, not the rider's whole history
      method: 'POST',
      headers: { apikey: ANON, ...keyAuth(ANON), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_id: c, p_token: k }),
    });
    if (!r.ok) return text('Lookup failed', 502);
    rows = await r.json();
  } catch { return text('Lookup failed', 502); }
  const row = Array.isArray(rows) ? rows.find((x) => x && x.id === b) : null;
  if (!row || !LIVE.has(row.status)) return text('This booking is not on your account.', 404);
  // The event starts on the booking's day in Jeddah (UTC+3, no clock changes): a start written in UTC can be the
  // evening before, and a night past midnight ends the next day.
  const day = String(row.session_date || row.session_id || '').slice(0, 10);
  const whole = st.length === 8;
  const startMs = Date.UTC(+st.slice(0, 4), +st.slice(4, 6) - 1, +st.slice(6, 8), +st.slice(9, 11), +st.slice(11, 13)) + (whole ? 0 : 3 * 36e5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || new Date(startMs).toISOString().slice(0, 10) !== day) return text('Bad request', 400);

  const origin = new URL(request.url).origin;
  const body = icsBody({
    uid: `booking-${b}@micromobility.sa`, st, en,
    ti: f('ti', 200) || 'MicroMobility', lo: f('lo', 300), de: f('de', 600), al: f('al', 300),
    pt: PT.test(f('pt', 60)) ? f('pt', 60) : '',
    url: ticketUrl(origin, b), alarms: whole ? ['-PT4H'] : rideAlarms(startMs - 3 * 36e5, Date.now()),
  });
  return new Response(body, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `inline; filename="micromobility-${day.replace(/-/g, '')}.ics"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

export function icsBody(ev) {
  return [...ICS_HEAD, ...icsEvent(ev, Math.floor(Date.now() / 1000), icsStamp(Date.now())), 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
const ICS_HEAD = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MicroMobility//Bookings//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
// A line is at most 75 bytes: a longer one goes on in the next, after a space (RFC 5545 3.1), never inside a letter.
function fold(l) {
  let out = '', n = 0;
  for (const ch of l) {
    const c = ch.codePointAt(0), b = c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4;
    if (n + b > 75) { out += '\r\n '; n = 1; }
    out += ch; n += b;
  }
  return out;
}
function icsStamp(ms) { return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''); }
// One event's lines: the booking's own file above holds one, the rider's calendar address below one per booking.
function icsEvent(ev, seq, now) {
  // RFC 5545 text: backslash, comma and semicolon escaped, a new line written as \n; no control characters.
  const esc = (s) => [...String(s).replace(/\r\n?/g, '\n')].filter((ch) => { const c = ch.charCodeAt(0); return c === 10 || (c >= 32 && c !== 127); }).join('')
    .replace(/[\\,;]/g, (x) => '\\' + x).replace(/\n/g, '\\n');
  return ['BEGIN:VEVENT',
    `UID:${ev.uid}`, `SEQUENCE:${seq}`, `DTSTAMP:${now}`,
    `DTSTART${ev.st.length === 8 ? ';VALUE=DATE' : ''}:${ev.st}`, `DTEND${ev.en.length === 8 ? ';VALUE=DATE' : ''}:${ev.en}`,
    `SUMMARY:${esc(ev.ti)}`,
    ...(ev.lo ? [`LOCATION:${esc(ev.lo)}`] : []),
    // the map an iPhone or a Mac draws
    ...(ev.pt ? [`GEO:${ev.pt.replace(',', ';')}`, `X-APPLE-STRUCTURED-LOCATION;VALUE=URI;X-APPLE-RADIUS=100;X-TITLE="${String(ev.lo || '').replace(/["\p{Cc}]/gu, ' ')}":geo:${ev.pt}`] : []),
    `DESCRIPTION:${esc(ev.de)}`,
    `URL:${ev.url}`,
    // a club session the rider has not booked rings no alarm (2026-11-18): only their own bookings do
    ...(ev.alarm === false ? [] : (ev.alarms || ['-PT2H']).flatMap((tr) => ['BEGIN:VALARM', `TRIGGER:${tr}`, 'ACTION:DISPLAY', `DESCRIPTION:${esc(ev.al || ev.ti)}`, 'END:VALARM'])),
    'END:VEVENT'];
}

function text(msg, status) {
  return new Response(msg, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}

// ── The rider's own calendar address (new features build F27, 2026-11-13) ────────────────────────────────────
// GET /api/ics?k=<key>: the bookings a rider still holds on sessions not yet over, as one calendar that a phone or a
// calendar service subscribes to (the Account row "Calendar" hands out webcal://<this address>, calendar-feed.js).
// The key is the rider's alone (calendar_feeds, migration 20261114082700); they replace it from the same pop-up, and
// the old address finds nobody from then on.
// - Nothing here writes the address or its key anywhere: no log line, no shared cache (private, no-store), no
//   redirect that would carry it on.
// - Metered per caller before anything is looked at (FEED_MAX in FEED_WINDOW_MS, per isolate, the way log-error.js
//   meters its senders) and per key by the database (calendar_feed answers 'busy'). Over either is a 429, which a
//   calendar takes as "keep what you have". The database cannot meter the caller: it sees this function's address.
// - A key of the wrong shape, or one nobody holds, gets an empty calendar: the answer a rider with no bookings gets,
//   so the address says nothing about a key. The database out of reach is a 503 for every key alike (an empty
//   calendar there would wipe a rider's events from their phone).
// - The events are written here, not by the page: no page is open when a calendar asks. The words are the app's own
//   (FEED_WORDS: the strings the ticket and the booking's file use, held equal by tests/calendar-feed.spec.ts), in
//   the language the rider had when they last opened the pop-up. What a session is called, when it starts and ends
//   and where it meets follow the page (app.src.html: _rideKind, KIND_TRAITS, downloadBookingICS, _venueName, fmt12h):
//   keep them in step. No price, no name, nobody else's booking.
// - Club sessions (2026-11-18, the user picked "Club calendar: the Calendar row would also offer every upcoming Saturday
//   ride and featured session, not just the rider's own bookings. It uses the existing calendar address."): when the
//   rider turned on "Club sessions too" in the pop-up, calendar_feed (20261118211000) also sends the Saturday rides (to
//   a member) and the featured dates they may see in the next 60 days, less what they hold, each marked club. Each is
//   its own event: UID club-<session> (a session they then book shows once, as the booking), named and timed as a
//   booking is, its place as the page names it, but never a breakfast spot, and no place or meeting point at all while
//   the spot is not told yet; the description opens with the booking app's link to that session (the booking link
//   first), the URL is that link, and it rings no alarm. No "your ticket" line: it is not booked.
const FEED_KEY = /^[0-9a-f]{64}$/;
// A subscribed calendar is fetched by the calendar service's own servers (Google, iCloud), many riders' addresses from
// a few of their addresses: 60 would refuse them and leave riders' calendars stale (bug hunt 2026-12-09). The key's own
// meter in the database stays the per-rider limit; this one only keeps one caller from flooding the database.
const FEED_MAX = 600, FEED_WINDOW_MS = 5 * 60000;
const _feedBy = new Map(); // caller -> { at, n }
const OPEN_MAX = 60;
const _openBy = new Map(); // the opening reminder's callers: a person's phone, not a calendar service

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url), now = Date.now();
  if (!feedGate(request.headers.get('cf-connecting-ip') || 'unknown', now)) return feedLater(429);
  const k = url.searchParams.get('k') || '';
  if (!FEED_KEY.test(k)) return feedAnswer(feedBody([], 'en', url.origin, now));
  const SUPA = env.SUPABASE_URL || 'https://qpffkzmsfyilicwcsszz.supabase.co';
  const ANON = env.SUPABASE_ANON_KEY;
  if (!ANON) return feedLater(503);
  let data;
  try {
    // The key travels in the body, as the rider's token does above: never in an address the database logs.
    const r = await fetchT(`${SUPA}/rest/v1/rpc/calendar_feed`, {
      method: 'POST',
      headers: { apikey: ANON, ...keyAuth(ANON), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_key: k }),
    });
    if (!r.ok) return feedLater(503);
    data = await r.json();
  } catch { return feedLater(503); }
  if (data && data.ok === false) return feedLater(429); // the address's own hourly budget is spent
  if (!data || data.ok !== true) return feedLater(503);
  return feedAnswer(feedBody(Array.isArray(data.items) ? data.items : [], data.lang, url.origin, now));
}

function feedGate(who, now, by = _feedBy, max = FEED_MAX) {
  const m = by.get(who);
  if (!m || now - m.at >= FEED_WINDOW_MS) {
    if (by.size > 5000) for (const [k, v] of by) if (now - v.at >= FEED_WINDOW_MS) by.delete(k);
    by.set(who, { at: now, n: 1 });
    return true;
  }
  m.n++;
  return m.n <= max;
}
function feedLater(status) {
  return new Response('', { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'private, no-store', 'retry-after': '600' } });
}
function feedAnswer(body) {
  return new Response(body, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="micromobility.ics"',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex, nofollow',
      'referrer-policy': 'no-referrer',
    },
  });
}

export const FEED_LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh'];
// Each row is the app's own string of that name, in FEED_LANGS order: ride = landJccCardTitle (a circuit night's name, Open
// Sports Day; the circuit is its place, the row jcc); the kinds = ev...Name;
// jcc, jyc, gym = evJccName, venueJyc, venueGymnation; meet = meetPointLbl; gather, start = commGatherShort,
// commStartShort; doors, heat = vlDoorsShort, vlHeatShort; arrive, dinner = fhArrive, fhDinner (the Farm House Night); dRide, dMeet, dBike, dVisit = icsDesc...; gMale, gFemale, gMixed = sgMale,
// sgFemale, sgMixed; alarm = icsAlarm.
export const FEED_WORDS = {
  ride: ['Open Sports Day', 'يوم الرياضة المفتوح', 'Journée sportive ouverte', 'Jornada deportiva abierta', 'Dia de esporte aberto', 'اوپن اسپورٹس ڈے', 'ओपन स्पोर्ट्स डे', 'Open Sports Day', 'खुला खेल दिवस', 'ওপেন স্পোর্টস ডে', 'Hari Sukan Terbuka', 'Offener Sporttag', 'Hari Olahraga Terbuka', 'オープン・スポーツデー', 'Открытый день спорта', '开放运动日'],
  petromin: ['Petromin night', 'ليلة بترومين', 'Soirée Petromin', 'Noche Petromin', 'Noite Petromin', 'پیٹرومن کی رات', 'पेट्रोमिन की रात', 'Petromin night', 'पेट्रोमिन को रात', 'Petromin-এর রাত', 'Malam Petromin', 'Petromin-Abend', 'Malam Petromin', 'Petrominナイト', 'Вечер Petromin', 'Petromin 之夜'],
  swim: ['Triathlon Pool Session', 'جلسة مسبح الترايثلون', 'Séance piscine triathlon', 'Sesión de piscina de triatlón', 'Sessão de piscina de triatlo', 'ٹرائیتھلون پول سیشن', 'ट्रायथलॉन पूल सेशन', 'Triathlon Pool Session', 'ट्रायथलन पूल सेसन', 'ট্রায়াথলন পুল সেশন', 'Sesi Kolam Triatlon', 'Triathlon-Schwimmeinheit im Pool', 'Sesi Renang Triathlon', 'トライアスロン・プールセッション', 'Триатлон: тренировка в бассейне', '铁人三项泳池训练'],
  workshop: ['T100 Triathlon Prep', 'T100 التحضير للترايثلون', 'Préparation triathlon T100', 'Preparación de triatlón T100', 'Preparação para triatlo T100', 'T100 ٹرائیتھلون تیاری', 'T100 ट्रायथलॉन तैयारी', 'T100 Triathlon Prep', 'T100 ट्रायथलन तयारी', 'T100 ট্রায়াথলন প্রস্তুতি', 'Persediaan Triatlon T100', 'T100-Triathlon-Vorbereitung', 'Persiapan Triathlon T100', 'T100トライアスロン対策', 'Подготовка к триатлону T100', 'T100 铁人三项备赛'],
  snd96: ['Saudi National Day 96 Ride', 'جولة اليوم الوطني السعودي 96', 'Sortie Fête nationale saoudienne 96', 'Ruta del Día Nacional Saudí 96', 'Passeio do Dia Nacional Saudita 96', 'سعودی قومی دن 96 رائیڈ', 'सऊदी राष्ट्रीय दिवस 96 राइड', 'Saudi National Day 96 Ride', 'साउदी राष्ट्रिय दिवस 96 राइड', 'সৌদি জাতীয় দিবস 96 রাইড', 'Kayuhan Hari Kebangsaan Saudi ke-96', 'Ausfahrt zum 96. saudischen Nationalfeiertag', 'Gowes Hari Nasional Saudi ke-96', '第96回サウジ建国記念日ライド', 'Заезд к 96-му Национальному дню Саудовской Аравии', '沙特第 96 个国庆日骑行'],
  event: ['Event', 'فعالية', 'Événement', 'Evento', 'Evento', 'ایونٹ', 'इवेंट', 'Event', 'इभेन्ट', 'ইভেন্ট', 'Acara', 'Event', 'Acara', 'イベント', 'Мероприятие', '活动'],
  runher: ['Run for Her', 'نركض لأجلها', 'Run for Her', 'Run for Her', 'Run for Her', 'Run for Her', 'Run for Her', 'Run for Her', 'Run for Her', 'Run for Her', 'Run for Her', 'Run for Her', 'Run for Her', 'Run for Her', 'Run for Her', 'Run for Her'],
  vlap: ['Victory Lap', 'فيكتوري لاب', 'Victory Lap', 'Victory Lap', 'Victory Lap', 'Victory Lap', 'Victory Lap', 'Victory Lap', 'Victory Lap', 'Victory Lap', 'Victory Lap', 'Victory Lap', 'Victory Lap', 'Victory Lap', 'Victory Lap', 'Victory Lap'],
  arena: ['Arena Heros Hybrid Race', 'سباق أرينا هيروز الهجين', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race', 'Arena Heros Hybrid Race'],
  defe5k: ['DEFE 5KM Run', 'سباق دفء 5 كم', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run', 'DEFE 5KM Run'],
  rm10k: ['Riyadh Marathon Build Up Race', 'السباق التحضيري لماراثون الرياض', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race', 'Riyadh Marathon Build Up Race'], // the Riyadh Marathon Build Up Race in Jeddah (2026-12-24)
  blood: ['MicroMobility Blood Donation', 'مايكروموبيليتي التبرع بالدم', 'MicroMobility Don de sang', 'MicroMobility Donación de sangre', 'MicroMobility Doação de sangue', 'MicroMobility خون کا عطیہ', 'MicroMobility रक्तदान', 'MicroMobility Pagbibigay ng Dugo', 'MicroMobility रक्तदान', 'MicroMobility রক্তদান', 'Derma Darah MicroMobility', 'MicroMobility Blutspende', 'Donor Darah MicroMobility', 'MicroMobility献血会', 'День донора MicroMobility', 'MicroMobility 献血活动'],
  yoga: ['Hatha Yoga for Cyclists', 'هاثا يوغا لراكبي الدراجات', 'Hatha yoga pour cyclistes', 'Hatha yoga para ciclistas', 'Hatha ioga para ciclistas', 'سائیکل سواروں کے لیے ہٹھ یوگا', 'साइकिल चालकों के लिए हठ योग', 'Hatha Yoga para sa mga Siklista', 'साइकल चालकहरूका लागि हठ योग', 'সাইক্লিস্টদের জন্য হঠ যোগ', 'Hatha Yoga untuk Penunggang Basikal', 'Hatha-Yoga für Radfahrer', 'Hatha Yoga untuk Pesepeda', 'サイクリストのためのハタヨガ', 'Хатха-йога для велосипедистов', '骑行者哈他瑜伽'],
  ktri: ['KAUST Triathlon', 'ترايثلون كاوست', 'KAUST Triathlon', 'KAUST Triathlon', 'KAUST Triathlon', 'KAUST ٹرائیتھلون', 'KAUST ट्रायथलॉन', 'KAUST Triathlon', 'KAUST ट्राइथलन', 'KAUST ট্রায়াথলন', 'KAUST Triathlon', 'KAUST Triathlon', 'KAUST Triathlon', 'KAUST Triathlon', 'KAUST Triathlon', 'KAUST Triathlon'],
  paint: ['Tee Painting Workshop', 'ورشة الرسم على التيشيرت', 'Atelier de peinture sur t-shirt', 'Taller de pintura de camisetas', 'Oficina de pintura de camisetas', 'ٹی شرٹ پینٹنگ ورکشاپ', 'टी-शर्ट पेंटिंग वर्कशॉप', 'Workshop sa Pagpipinta ng T-shirt', 'टी-सर्ट चित्रकला कार्यशाला', 'টি-শার্ট পেইন্টিং কর্মশালা', 'Bengkel Melukis Baju-T', 'T-Shirt-Malworkshop', 'Workshop Melukis Kaus', 'Tシャツペインティング・ワークショップ', 'Мастер-класс по росписи футболок', 'T恤彩绘工作坊'],
  alula: ['AlUla Trail Race Trip', 'رحلة سباق درب العلا', 'Voyage AlUla Trail Race', 'Viaje AlUla Trail Race', 'Viagem AlUla Trail Race', 'العلا ٹریل ریس ٹرپ', 'अलउला ट्रेल रेस ट्रिप', 'AlUla Trail Race Trip', 'अलउला ट्रेल रेस यात्रा', 'আলউলা ট্রেইল রেস ট্রিপ', 'Trip AlUla Trail Race', 'AlUla-Trail-Race-Reise', 'Perjalanan AlUla Trail Race', 'アルウラ・トレイルレース・トリップ', 'Поездка на AlUla Trail Race', '埃尔奥拉越野赛之旅'],
  t100r: ['Saudi Arabia T100', 'T100 السعودية', 'T100 Arabie saoudite', 'T100 Arabia Saudita', 'T100 Arábia Saudita', 'سعودی عرب T100', 'सऊदी अरब T100', 'Saudi Arabia T100', 'साउदी अरब T100', 'সৌদি আরব T100', 'T100 Arab Saudi', 'Saudi Arabia T100', 'Saudi Arabia T100', 'サウジアラビア T100', 'T100 Саудовская Аравия', '沙特阿拉伯 T100'],
  tyouth: ['Triathlon Youth Session', 'جلسة الترايثلون للناشئين', 'Séance de triathlon jeunes', 'Sesión de triatlón juvenil', 'Sessão de triatlo jovem', 'ٹرائیتھلون یوتھ سیشن', 'ट्रायथलॉन युवा सत्र', 'Triathlon Youth Session', 'ट्रायथलन युवा सत्र', 'ট্রায়াথলন যুব সেশন', 'Sesi Triatlon Belia', 'Triathlon-Jugendtraining', 'Sesi Triatlon Remaja', 'トライアスロン・ユースセッション', 'Юношеская тренировка по триатлону', '铁人三项青少年训练课'],
  fri: ['Friday Ride', 'جولة الجمعة', 'Sortie du vendredi', 'Recorrido del viernes', 'Passeio de sexta-feira', 'جمعہ کی رائیڈ', 'शुक्रवार राइड', 'Ride tuwing Biyernes', 'शुक्रबार राइड', 'শুক্রবারের রাইড', 'Kayuhan Jumaat', 'Freitagsausfahrt', 'Gowes Jumat', '金曜ライド', 'Пятничный заезд', '周五骑行'],
  wed: ['Wednesday Community Ride', 'جولة الأربعاء المجتمعية', 'Sortie communautaire du mercredi', 'Recorrido comunitario del miércoles', 'Passeio comunitário de quarta-feira', 'بدھ کی کمیونٹی رائیڈ', 'बुधवार कम्युनिटी राइड', 'Community Ride tuwing Miyerkules', 'बुधबार सामुदायिक राइड', 'বুধবারের কমিউনিটি রাইড', 'Kayuhan Komuniti Rabu', 'Mittwochs-Community-Ausfahrt', 'Gowes Komunitas Rabu', '水曜コミュニティライド', 'Заезд сообщества по средам', '周三社区骑行'],
  farm: ['Farm House Night', 'ليلة المزرعة', 'Soirée à la ferme', 'Noche en la granja', 'Noite na fazenda', 'فارم ہاؤس نائٹ', 'फ़ार्म हाउस नाइट', 'Farm House Night', 'फार्म हाउस नाइट', 'ফার্ম হাউস নাইট', 'Malam di Ladang', 'Farmhaus-Abend', 'Malam Farm House', 'ファームハウス・ナイト', 'Вечер на ферме', '农场之夜'],
  ktbus: ['KAUST Triathlon Transport', 'النقل إلى ترايثلون كاوست', 'Transport KAUST Triathlon', 'Transporte al KAUST Triathlon', 'Transporte para o KAUST Triathlon', 'کاؤسٹ ٹرائتھلون ٹرانسپورٹ', 'KAUST ट्रायथलॉन ट्रांसपोर्ट', 'Sakay papuntang KAUST Triathlon', 'KAUST ट्रायथलन यातायात', 'KAUST ট্রায়াথলন পরিবহন', 'Pengangkutan KAUST Triathlon', 'KAUST Triathlon Transfer', 'Transportasi KAUST Triathlon', 'KAUST Triathlon 送迎', 'Трансфер на KAUST Triathlon', 'KAUST Triathlon 交通'],
  testride: ['Test ride', 'تجربة دراجة', 'Essai de vélo', 'Prueba de bicicleta', 'Teste de bicicleta', 'سائیکل کی آزمائشی سواری', 'साइकिल की टेस्ट राइड', 'Test ride ng bisikleta', 'साइकलको टेस्ट राइड', 'সাইকেলের টেস্ট রাইড', 'Kayuhan percubaan', 'Probefahrt', 'Uji coba sepeda', '試乗', 'Тест-драйв велосипеда', '试骑'],
  saturday: ['Saturday Social Ride', 'جولة السبت الاجتماعية', 'Sortie sociale du samedi', 'Recorrido social del sábado', 'Passeio social de sábado', 'ہفتے کی سوشل رائیڈ', 'शनिवार सोशल राइड', 'Saturday Social Ride', 'शनिबार सामाजिक राइड', 'শনিবারের সোশ্যাল রাইড', 'Kayuhan Sosial Sabtu', 'Gesellige Samstagsausfahrt', 'Gowes Santai Sabtu', '土曜ソーシャルライド', 'Субботний дружеский заезд', '周六社交骑行'],
  jcc: ['Jeddah Corniche Circuit', 'حلبة كورنيش جدة', 'Circuit de la Corniche de Djeddah', 'Circuito de la Corniche de Yeda', 'Circuito da Corniche de Jeddah', 'جدہ کورنیش سرکٹ', 'जेद्दाह कॉर्निश सर्किट', 'Jeddah Corniche Circuit', 'जेद्दा कोर्निश सर्किट', 'জেদ্দা কর্নিশ সার্কিট', 'Litar Corniche Jeddah', 'Jeddah Corniche Circuit', 'Sirkuit Jeddah Corniche', 'ジェッダ・コーニッシュ・サーキット', 'Трасса Джидда-Корниш', '吉达滨海赛道'],
  jyc: ['Jeddah Yacht Club', 'نادي جدة لليخوت', 'Jeddah Yacht Club', 'Jeddah Yacht Club', 'Jeddah Yacht Club', 'جدہ یاٹ کلب', 'जेद्दाह यॉट क्लब', 'Jeddah Yacht Club', 'जेद्दा याट क्लब', 'জেদ্দা ইয়ট ক্লাব', 'Jeddah Yacht Club', 'Jeddah Yacht Club', 'Jeddah Yacht Club', 'ジェッダ・ヨットクラブ', 'Яхт-клуб Джидды', '吉达游艇俱乐部'],
  gym: ['Gymnation, Tahlia Street', 'Gymnation، شارع التحلية', 'Gymnation, rue Tahlia', 'Gymnation, calle Tahlia', 'Gymnation, rua Tahlia', 'Gymnation، تحلیہ اسٹریٹ', 'Gymnation, तहलिया स्ट्रीट', 'Gymnation, Tahlia Street', 'Gymnation, तहलिया स्ट्रिट', 'Gymnation, তাহলিয়া স্ট্রিট', 'Gymnation, Jalan Tahlia', 'Gymnation, Tahlia Street', 'Gymnation, Jalan Tahlia', 'Gymnation（タハリア通り）', 'Gymnation, улица Тахлия', 'Gymnation（Tahlia 街）'],
  prom: ['Jeddah Promenade', 'بروميناد جدة', 'Jeddah Promenade', 'Jeddah Promenade', 'Jeddah Promenade', 'جدہ پرومینیڈ', 'जेद्दा प्रोमेनेड', 'Jeddah Promenade', 'जेद्दा प्रोमेनेड', 'জেদ্দা প্রমেনেড', 'Jeddah Promenade', 'Jeddah Promenade', 'Jeddah Promenade', 'ジェッダ・プロムナード', 'Джидда-Променад', '吉达滨海步道'],
  jed: ['Jeddah', 'جدة', 'Djeddah', 'Yeda', 'Jeddah', 'جدہ', 'जेद्दाह', 'Jeddah', 'जेद्दा', 'জেদ্দা', 'Jeddah', 'Jeddah', 'Jeddah', 'ジェッダ', 'Джидда', '吉达'],
  alu: ['AlUla', 'العلا', 'AlUla', 'AlUla', 'AlUla', 'العلا', 'अलउला', 'AlUla', 'अलउला', 'আলউলা', 'AlUla', 'AlUla', 'AlUla', 'アルウラ', 'Эль-Ула', '埃尔奥拉'],
  kub: ['KAUST Urban Beach', 'الشاطئ الحضري في كاوست', 'KAUST Urban Beach', 'KAUST Urban Beach', 'KAUST Urban Beach', 'KAUST اربن بیچ', 'KAUST अर्बन बीच', 'KAUST Urban Beach', 'KAUST अर्बन बिच', 'KAUST আরবান বিচ', 'KAUST Urban Beach', 'KAUST Urban Beach', 'KAUST Urban Beach', 'KAUSTアーバンビーチ', 'KAUST Urban Beach', 'KAUST 城市海滩'],
  meet: ['Meeting point', 'نقطة التجمع', 'Point de rendez-vous', 'Punto de encuentro', 'Ponto de encontro', 'ملاقات کی جگہ', 'मिलने की जगह', 'Tagpuan', 'भेट्ने ठाउँ', 'মিলনস্থল', 'Tempat berkumpul', 'Treffpunkt', 'Titik kumpul', '集合場所', 'Место сбора', '集合地点'],
  gather: ['Gathering', 'التجمع', 'Rassemblement', 'Encuentro', 'Encontro', 'اجتماع', 'एकत्रण', 'Pagtitipon', 'भेला', 'জড়ো হওয়া', 'Berkumpul', 'Treffen', 'Kumpul', '集合', 'Сбор', '集合'],
  start: ['Start', 'الانطلاق', 'Départ', 'Salida', 'Saída', 'آغاز', 'शुरू', 'Simula', 'सुरु', 'শুরু', 'Mula', 'Start', 'Mulai', '開始', 'Старт', '开始'],
  doors: ['Doors open', 'فتح الأبواب', 'Ouverture des portes', 'Apertura de puertas', 'Abertura dos portões', 'دروازے کھلنے کا وقت', 'दरवाज़े खुलेंगे', 'Bukas ang pinto', 'ढोका खुल्ने', 'দরজা খুলবে', 'Pintu dibuka', 'Einlass', 'Pintu dibuka', '開場', 'Открытие дверей', '开门'],
  arrive: ['Arrival', 'الوصول', 'Arrivée', 'Llegada', 'Chegada', 'آمد', 'आगमन', 'Pagdating', 'आगमन', 'আগমন', 'Ketibaan', 'Ankunft', 'Kedatangan', '到着', 'Прибытие', '抵达'],
  dinner: ['Dinner', 'العشاء', 'Dîner', 'Cena', 'Jantar', 'رات کا کھانا', 'रात का खाना', 'Hapunan', 'बेलुकीको खाना', 'রাতের খাবার', 'Makan malam', 'Abendessen', 'Makan malam', 'ディナー', 'Ужин', '晚餐'],
  heat: ['First heat', 'أول دفعة', 'Première vague', 'Primera tanda', 'Primeira bateria', 'پہلی ہیٹ', 'पहली हीट', 'Unang heat', 'पहिलो हिट', 'প্রথম হিট', 'Saringan pertama', 'Erster Heat', 'Heat pertama', '第1ヒート', 'Первый старт', '首轮出发'],
  // the group booked on a ride with groups, and its distance (_rgSaid, _rgKmTxt)
  rgBeg: ['Beginners’ group', 'مجموعة المبتدئين', 'Groupe débutants', 'Grupo de principiantes', 'Grupo iniciante', 'ابتدائی گروپ', 'शुरुआती ग्रुप', 'Grupo ng mga baguhan', 'सुरुवाती समूह', 'শিক্ষানবিশ গ্রুপ', 'Kumpulan pemula', 'Einsteigergruppe', 'Grup pemula', '初心者グループ', 'Группа новичков', '新手组'],
  rgInt: ['Intermediates’ group', 'مجموعة المتوسطين', 'Groupe intermédiaires', 'Grupo intermedio', 'Grupo intermediário', 'درمیانہ گروپ', 'मध्यम ग्रुप', 'Grupo ng mga intermediate', 'मध्यम समूह', 'মাঝারি গ্রুপ', 'Kumpulan pertengahan', 'Fortgeschrittenengruppe', 'Grup menengah', '中級者グループ', 'Группа среднего уровня', '进阶组'],
  km: ['{0} km', '{0} كم', '{0} km', '{0} km', '{0} km', '{0} کلومیٹر', '{0} किमी', '{0} km', '{0} किमी', '{0} কিমি', '{0} km', '{0} km', '{0} km', '{0} km', '{0} км', '{0} 公里'],
  dRide: ['Your MicroMobility ride. Be at the meeting point by the gathering time and show your ticket there.', 'جولتك مع مايكروموبيليتي. يُرجى الحضور إلى نقطة التجمع بحلول وقت التجمع وإظهار التذكرة هناك.', 'Votre sortie MicroMobility. Soyez au point de rendez-vous à l’heure de rassemblement et présentez-y votre billet.', 'Tu recorrido con MicroMobility. Llega al punto de encuentro a la hora de encuentro y muestra allí tu entrada.', 'O seu passeio MicroMobility. Esteja no ponto de encontro no horário de encontro e mostre lá o seu bilhete.', 'آپ کی MicroMobility رائیڈ۔ اجتماع کے وقت تک ملاقات کی جگہ پر پہنچیں اور وہاں اپنا ٹکٹ دکھائیں۔', 'आपकी MicroMobility राइड। एकत्र होने के समय तक मिलने की जगह पर पहुँचें और वहाँ अपना टिकट दिखाएँ।', 'Ang iyong ride sa MicroMobility. Pumunta sa meeting point bago ang oras ng pagtitipon at ipakita roon ang iyong ticket.', 'तपाईंको MicroMobility राइड। भेला हुने समयसम्म भेट्ने ठाउँमा आइपुग्नुहोस् र त्यहाँ आफ्नो टिकट देखाउनुहोस्।', 'আপনার MicroMobility রাইড। জড়ো হওয়ার সময়ের মধ্যে মিলনস্থলে পৌঁছান এবং সেখানে আপনার টিকিট দেখান।', 'Kayuhan MicroMobility anda. Berada di tempat berkumpul sebelum waktu berkumpul dan tunjukkan tiket anda di sana.', 'Deine Fahrt mit MicroMobility. Sei zur Treffzeit am Treffpunkt und zeig dort dein Ticket.', 'Gowes MicroMobility Anda. Tiba di titik kumpul sebelum waktu berkumpul dan tunjukkan tiket Anda di sana.', 'MicroMobilityのライドです。集合時刻までに集合場所に到着し、チケットをご提示ください。', 'Ваш заезд MicroMobility. Будьте на месте сбора ко времени сбора и покажите там билет.', '您的 MicroMobility 骑行。请在集合时间前到达集合地点，并在那里出示您的票。'],
  dMeet: ['Your MicroMobility booking. Be at the meeting point by the gathering time and show your ticket there.', 'حجزك مع مايكروموبيليتي. يُرجى الحضور إلى نقطة التجمع بحلول وقت التجمع وإظهار التذكرة هناك.', 'Votre réservation MicroMobility. Soyez au point de rendez-vous à l’heure de rassemblement et présentez-y votre billet.', 'Tu reserva de MicroMobility. Llega al punto de encuentro a la hora de encuentro y muestra allí tu entrada.', 'A sua reserva MicroMobility. Esteja no ponto de encontro no horário de encontro e mostre lá o seu bilhete.', 'آپ کی MicroMobility بکنگ۔ اجتماع کے وقت تک ملاقات کی جگہ پر پہنچیں اور وہاں اپنا ٹکٹ دکھائیں۔', 'आपकी MicroMobility बुकिंग। एकत्र होने के समय तक मिलने की जगह पर पहुँचें और वहाँ अपना टिकट दिखाएँ।', 'Ang iyong booking sa MicroMobility. Pumunta sa meeting point bago ang oras ng pagtitipon at ipakita roon ang iyong ticket.', 'तपाईंको MicroMobility बुकिङ। भेला हुने समयसम्म भेट्ने ठाउँमा आइपुग्नुहोस् र त्यहाँ आफ्नो टिकट देखाउनुहोस्।', 'আপনার MicroMobility বুকিং। জড়ো হওয়ার সময়ের মধ্যে মিলনস্থলে পৌঁছান এবং সেখানে আপনার টিকিট দেখান।', 'Tempahan MicroMobility anda. Berada di tempat berkumpul sebelum waktu berkumpul dan tunjukkan tiket anda di sana.', 'Deine Buchung bei MicroMobility. Sei zur Sammelzeit am Treffpunkt und zeig dort dein Ticket.', 'Pemesanan MicroMobility Anda. Hadirlah di titik kumpul pada waktu berkumpul dan tunjukkan tiket Anda di sana.', 'MicroMobilityのご予約です。集合時間までに集合場所にお越しのうえ、その場でチケットをご提示ください。', 'Ваша бронь в MicroMobility. Будьте на месте встречи ко времени сбора и покажите там билет.', '您在 MicroMobility 的预订。请在集合时间前到达集合点，并在那里出示您的票。'],
  dBike: ['Your MicroMobility bike rental. Arrive 10 minutes early and show your ticket at the booth.', 'حجز دراجتك من مايكروموبيليتي. يُرجى الحضور قبل الموعد بـ 10 دقائق وإظهار التذكرة عند الكشك.', 'Votre location de vélo MicroMobility. Arrivez 10 minutes en avance et présentez votre billet au stand.', 'Tu alquiler de bicicleta de MicroMobility. Llega 10 minutos antes y muestra tu entrada en el puesto.', 'O seu aluguel de bicicleta MicroMobility. Chegue 10 minutos antes e mostre o seu bilhete no estande.', 'آپ کی MicroMobility سائیکل کرایہ کی بکنگ۔ 10 منٹ پہلے پہنچیں اور بوتھ پر اپنا ٹکٹ دکھائیں۔', 'आपकी MicroMobility साइकिल किराये की बुकिंग। 10 मिनट पहले पहुँचें और बूथ पर अपना टिकट दिखाएँ।', 'Ang iyong pag-upa ng bisikleta sa MicroMobility. Dumating nang 10 minuto nang maaga at ipakita ang iyong ticket sa booth.', 'तपाईंको MicroMobility साइकल भाडाको बुकिङ। 10 मिनेट अगाडि आइपुग्नुहोस् र बुथमा आफ्नो टिकट देखाउनुहोस्।', 'আপনার MicroMobility সাইকেল ভাড়ার বুকিং। 10 মিনিট আগে পৌঁছান এবং বুথে আপনার টিকিট দেখান।', 'Sewaan basikal MicroMobility anda. Tiba 10 minit lebih awal dan tunjukkan tiket anda di gerai.', 'Dein Leihrad von MicroMobility. Komm 10 Minuten früher und zeig dein Ticket am Stand.', 'Sewa sepeda MicroMobility Anda. Datang 10 menit lebih awal dan tunjukkan tiket Anda di loket.', 'MicroMobilityのレンタサイクルです。10分前に到着し、ブースでチケットをご提示ください。', 'Ваш прокат велосипеда MicroMobility. Приходите за 10 минут и покажите билет на стойке.', '您的 MicroMobility 自行车租赁。请提前 10 分钟到达，并在服务台出示您的票。'],
  dVisit: ['Your MicroMobility booking. Arrive 10 minutes early and show your ticket when you arrive.', 'حجزك مع مايكروموبيليتي. يُرجى الحضور قبل الموعد بـ 10 دقائق وإظهار التذكرة عند الوصول.', 'Votre réservation MicroMobility. Arrivez 10 minutes en avance et présentez votre billet à votre arrivée.', 'Tu reserva de MicroMobility. Llega 10 minutos antes y muestra tu entrada al llegar.', 'A sua reserva MicroMobility. Chegue 10 minutos antes e mostre o seu bilhete ao chegar.', 'آپ کی MicroMobility بکنگ۔ 10 منٹ پہلے پہنچیں اور پہنچنے پر اپنا ٹکٹ دکھائیں۔', 'आपकी MicroMobility बुकिंग। 10 मिनट पहले पहुँचें और पहुँचने पर अपना टिकट दिखाएँ।', 'Ang iyong booking sa MicroMobility. Dumating nang 10 minuto nang maaga at ipakita ang iyong ticket pagdating mo.', 'तपाईंको MicroMobility बुकिङ। 10 मिनेट अगाडि आइपुग्नुहोस् र आइपुग्दा आफ्नो टिकट देखाउनुहोस्।', 'আপনার MicroMobility বুকিং। 10 মিনিট আগে পৌঁছান এবং পৌঁছে আপনার টিকিট দেখান।', 'Tempahan MicroMobility anda. Tiba 10 minit lebih awal dan tunjukkan tiket anda apabila tiba.', 'Deine Buchung bei MicroMobility. Komm 10 Minuten früher und zeig dein Ticket bei der Ankunft.', 'Pemesanan MicroMobility Anda. Datanglah 10 menit lebih awal dan tunjukkan tiket Anda saat tiba.', 'MicroMobilityのご予約です。10分前にお越しのうえ、到着時にチケットをご提示ください。', 'Ваша бронь в MicroMobility. Приходите на 10 минут раньше и покажите билет по прибытии.', '您在 MicroMobility 的预订。请提前 10 分钟到达，并在到达时出示您的票。'],
  gMale: ['Men only', 'للرجال فقط', 'Hommes uniquement', 'Solo hombres', 'Só homens', 'صرف مردوں کے لیے', 'केवल पुरुष', 'Lalaki lamang', 'पुरुष मात्र', 'শুধু পুরুষ', 'Lelaki sahaja', 'Nur Männer', 'Khusus pria', '男性限定', 'Только для мужчин', '仅限男性'],
  gFemale: ['Women only', 'للنساء فقط', 'Femmes uniquement', 'Solo mujeres', 'Só mulheres', 'صرف خواتین کے لیے', 'केवल महिलाएँ', 'Babae lamang', 'महिला मात्र', 'শুধু নারী', 'Wanita sahaja', 'Nur Frauen', 'Khusus wanita', '女性限定', 'Только для женщин', '仅限女性'],
  gMixed: ['Mixed', 'مختلط', 'Mixte', 'Mixta', 'Mista', 'مخلوط', 'मिश्रित', 'Halo', 'मिश्रित', 'মিশ্র', 'Campuran', 'Gemischt', 'Campuran', '男女混合', 'Смешанная группа', '男女混合'],
  alarm: ['Reminder: {0}', 'تذكير: {0}', 'Rappel : {0}', 'Recordatorio: {0}', 'Lembrete: {0}', 'یاد دہانی: {0}', 'रिमाइंडर: {0}', 'Paalala: {0}', 'सम्झना: {0}', 'অনুস্মারক: {0}', 'Peringatan: {0}', 'Erinnerung: {0}', 'Pengingat: {0}', 'リマインダー：{0}', 'Напоминание: {0}', '提醒：{0}'],
};
const FEED_KINDS = ['petromin', 'swim', 'workshop', 'runher', 'vlap', 'arena', 'defe5k', 'rm10k', 'blood', 'yoga', 'farm', 'ktri', 't100r', 'paint', 'alula', 'wed', 'fri', 'tyouth', 'ktbus', 'testride'];
// The kinds with bike:false in the app's KIND_TRAITS (tests/calendar-feed.spec.ts holds them equal); the Friday Ride too
// (full review 2026-12-22: it got the bike-ride words the booking's own file does not write).
export const FEED_NO_BIKE = new Set(['swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'rm10k', 'blood', 'yoga', 'farm', 'ktri', 't100r', 'paint', 'alula', 'ktbus', 'fri']);
const FEED_GATHERS = new Set(['saturday', 'snd96', 'runher', 'vlap', 'farm', 'wed', 'fri', 'rm10k']); // their times are "gathering, then start" (the Farm House Night: arrival, then dinner)
const FEED_VENUE = { JCC: 'jcc', JYC: 'jyc', 'Gymnation, Tahlia Street': 'gym', 'Jeddah Promenade': 'prom', Jeddah: 'jed', AlUla: 'alu', 'KAUST Urban Beach': 'kub' };

// The calendar: one event per row the database answered with, less what has already ended.
export function feedBody(items, lang, origin, nowMs) {
  const li = FEED_LANGS.indexOf(lang), L = li < 0 ? 0 : li;
  const w = (k) => { const row = FEED_WORDS[k] || ['']; return row[L] || row[0]; };
  const out = [...ICS_HEAD, 'X-WR-CALNAME:MicroMobility', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  const seq = Math.floor(nowMs / 1000), now = icsStamp(nowMs), seen = new Set();
  for (const r of Array.isArray(items) ? items : []) {
    const ev = r && r.open === true ? feedOpening(r, w, L, origin) : feedEvent(r, w, FEED_LANGS[L], origin, nowMs);
    if (!ev || ev.endMs <= nowMs || seen.has(ev.uid)) continue;
    seen.add(ev.uid);
    out.push(...icsEvent(ev, seq, now));
  }
  out.push('END:VCALENDAR', '');
  return out.map(fold).join('\r\n');
}

// Which ride a session is (_rideKind): the National Day ride by its own mark, every other community session by its
// kind (a Saturday ride when it carries none), and anything else a night on the circuit.
function feedKind(r) {
  const k = r.rk, comm = r.ek === 'community' && k !== 'snd96';
  if (k === 'snd96') return 'snd96';
  if (!comm) return 'jcc';
  if (k === 'event') return 'event';
  return FEED_KINDS.includes(k) ? k : 'saturday';
}
function feedText(v) { return String(v == null ? '' : v).trim().slice(0, 200); }
// A stored link is served only as a plain http(s) address (_safeUrl); marks nobody can see are dropped first.
function feedUrl(v) {
  const s = String(v == null ? '' : v).replace(/\p{Cf}/gu, '').trim().slice(0, 500);
  return /^https?:\/\/[^\s"<>`]+$/i.test(s) ? s : '';
}
// "6:30 AM", "7 PM" (fmt12h): Arabic marks the half of the day its own way, Urdu names the part of the day, and a
// language that writes the day in 24 hours reads 19:00 (the page's _hcOf; English keeps 7 PM).
const FEED_H24 = /^(fr|es|pt|ne|de|id|ja|ru|zh)$/;
function feedTime(h, mm, lang) {
  const hr = +h % 24, h12 = hr % 12 || 12;
  if (FEED_H24.test(lang)) {
    try { return new Intl.DateTimeFormat(`${FEED_LOC[lang]}-u-ca-gregory-nu-latn`, { hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }).format(Date.UTC(2000, 0, 1, hr, +mm)); } catch { return `${hr}:${mm}`; }
  }
  const suf = lang === 'ur' ? (hr < 4 || hr >= 20 ? 'رات' : hr < 12 ? 'صبح' : hr < 16 ? 'دوپہر' : hr < 18 ? 'سہ پہر' : 'شام')
    : hr >= 12 ? (lang === 'ar' ? 'م' : 'PM') : (lang === 'ar' ? 'ص' : 'AM');
  return mm === '00' ? `${h12} ${suf}` : `${h12}:${mm} ${suf}`;
}
// "Sat, 26 Dec" as the booking's own alert writes the day (_fmtD): the app's locales, digits 0-9, the Gregorian year.
const FEED_LOC = { en: 'en-GB', ar: 'ar', fr: 'fr-FR', es: 'es-ES', pt: 'pt-BR', ur: 'ur-PK', hi: 'hi-IN', tl: 'fil-PH', ne: 'ne-NP', bn: 'bn-BD', ms: 'ms-MY', de: 'de-DE', id: 'id-ID', ja: 'ja-JP', ru: 'ru-RU', zh: 'zh-CN' };
function feedDay(day, lang) {
  const s = new Intl.DateTimeFormat(`${FEED_LOC[lang] || 'en-GB'}-u-ca-gregory-nu-latn`, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Riyadh' }).format(new Date(`${day}T12:00:00+03:00`));
  return lang === 'ar' ? s.replace(/^(\S+)، /, '$1 ') : s; // Arabic: no comma after the weekday, as the page writes a day (_fmtD)
}
const FEED_GROUP_KM = { beg: 20, int: 40, f60: 60, f80: 80 };
function feedEvent(r, w, lang, origin, nowMs) {
  if (!r || typeof r !== 'object') return null;
  const day = String(r.date || '').slice(0, 10), id = String(r.id || '').replace(/[^\w-]/g, '').slice(0, 64);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !id) return null;
  // A club session (20261118211000): its id is the session's, and it opens the booking app on that date.
  const club = r.club === true, page = club ? `${origin}/?ev=community&session=${encodeURIComponent(id)}` : '';
  const kind = feedKind(r), gathers = FEED_GATHERS.has(kind), bike = !FEED_NO_BIKE.has(kind);
  // The times as the booking's own file writes them (downloadBookingICS): a session that gathers stores "gathering,
  // then start", so it begins at the gathering and ends two hours after the start; every other stores "start, end".
  // An end at or before the start is the next day's. Written in UTC from Jeddah's clock (UTC+3, no clock changes).
  // One time alone is the start, and the entry is two hours long. The AlUla trip is whole days, from its check-in to its
  // check-out (r.out; an older calendar_feed sends none: two nights), its alarm at 20:00 the evening before.
  const m = String(r.time || '').match(/(\d{1,2}):(\d{2})(?:\s*[-–]\s*(\d{1,2}):(\d{2}))?/), whole = kind === 'alula';
  let s = 540, e = 660;
  if (m) { s = +m[1] * 60 + +m[2]; e = m[3] ? (+m[3] + (gathers ? 2 : 0)) * 60 + +m[4] : s + 120; if (e <= s) e += 1440; }
  if (whole) { s = 0; e = 1440 * (1 + Math.round(((/^\d{4}-\d{2}-\d{2}$/.test(r.out || '') && r.out > day ? Date.parse(r.out) : Date.parse(day) + 2 * 864e5) - Date.parse(day)) / 864e5)); }
  const base = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) - 3 * 36e5;
  // The name staff gave it (its Arabic one on an Arabic calendar), else the kind's own; a circuit night has none.
  const name = kind === 'jcc' ? w('ride') : (lang === 'ar' && feedText(r.title_ar)) || feedText(r.title) || w(kind);
  // Where: the meeting point's own link where the session has one (_ownMapUrl), else the venue by name (_venueName).
  // A ride whose spot is not told yet comes without its location (calendar_feed blanks it): it names none.
  const comm = r.ek === 'community' && r.rk !== 'snd96';
  const meetsAt = (comm && r.appr !== false) || kind === 'runher' || kind === 'defe5k' || kind === 'rm10k' || kind === 'arena' || kind === 'wed' || kind === 'fri' || kind === 'tyouth' || kind === 'ktbus'; // the KAUST transport gathers at the Saturday ride's point too (the app's _meetsAt, 2026-12-02) // the Wednesday Community Ride meets where the Saturday ride starts (2026-11-25)
  const link = club && r.held ? '' : feedUrl(r.meet), meet = (meetsAt || kind === 'yoga' || kind === 'farm' || kind === 'ktri' || kind === 'paint') && link ? link : '';
  let lo = meet, pt = '';
  if (!lo && !r.held) {
    const loc = feedText(r.loc) || (kind === 'runher' ? 'JYC' : kind === 'rm10k' ? 'Jeddah Promenade' : kind === 'ktri' ? 'KAUST Urban Beach' : kind === 't100r' ? 'Jeddah' : kind === 'alula' ? 'AlUla' : kind === 'vlap' || kind === 'defe5k' || kind === 'blood' ? 'JCC' : '');
    lo = Object.prototype.hasOwnProperty.call(FEED_VENUE, loc) ? w(FEED_VENUE[loc]) : loc || w('jcc');
    if (loc === 'JCC' || (!loc && !meetsAt)) pt = JCC_PT; // the circuit's booth; a meeting point staff set is known here by its link alone
  }
  const de = club ? [page] : [];
  if (gathers && m && m[3]) de.push(`${w(kind === 'vlap' ? 'doors' : kind === 'farm' ? 'arrive' : 'gather')} ${feedTime(m[1], m[2], lang)} · ${w(kind === 'vlap' ? 'heat' : kind === 'farm' ? 'dinner' : 'start')} ${feedTime(m[3], m[4], lang)}`);
  if (!club) de.push(w(gathers ? (bike ? 'dRide' : 'dMeet') : bike ? 'dBike' : 'dVisit'));
  // The group booked, as the booking's own file says it: a Friday option goes by its distance. An older calendar_feed (before
  // 20261227165000) sends none.
  if (Object.prototype.hasOwnProperty.call(FEED_GROUP_KM, r.rg) && kind === (r.rg === 'beg' || r.rg === 'int' ? 'saturday' : 'fri')) { // a group of this kind of ride (_rgFor)
    const v = Number(r.km), km = w('km').replace('{0}', String(v > 0 && v <= 500 ? v : FEED_GROUP_KM[r.rg]));
    de.push(r.rg === 'beg' ? `${w('rgBeg')} · ${km}` : r.rg === 'int' ? `${w('rgInt')} · ${km}` : km);
  }
  // Who the session is for, as the booking's own file says it (_sgTxt): men only, women only, or mixed at the pool. An older
  // calendar_feed (before 20261225200200) sends no gender_only: nothing is said then. The breakfast spot's "told on" line
  // stays the file's own: it says "Tomorrow", which a calendar kept for weeks would go on saying.
  if ('gender_only' in r) {
    const g = r.gender_only === 'male' ? 'gMale' : r.gender_only === 'female' ? 'gFemale' : kind === 'swim' ? 'gMixed' : '';
    if (g) de.push(w(g));
  }
  if (meet) de.push(`${w('meet')}: ${meet}`);
  const endMs = base + e * 6e4;
  return {
    uid: `${club ? 'club' : 'booking'}-${id}@micromobility.sa`, st: whole ? day.replace(/-/g, '') : icsStamp(base + s * 6e4), en: whole ? icsStamp(endMs + 3 * 36e5).slice(0, 8) : icsStamp(endMs), endMs,
    ti: name, lo, pt, de: de.join('\n'), url: page || ticketUrl(origin, id), alarm: !club, alarms: whole ? ['-PT4H'] : rideAlarms(base + s * 6e4, nowMs),
    // the alert says the day, the time and the place (2026-12-25)
    al: w('alarm').replace('{0}', () => [name, feedDay(day, lang), whole ? '' : feedTime(String(Math.floor(s / 60)), String(s % 60).padStart(2, '0'), lang), meet ? w('meet') : lo].filter(Boolean).join(' · ')),
  };
}

// A moment booking opens (engagement-6, 2026-12-25; the rider turned "Booking openings too" on, _feed_openings answers it):
// the one-off file's event, with its id, its 15 minutes and its two alarms.
function feedOpening(r, w, L, origin) {
  const id = String(r.id || '').slice(0, 64), ms = Date.parse(r.at || '');
  if (!OPEN_ID.test(id) || !isFinite(ms)) return null;
  const kind = feedKind(r), name = kind === 'jcc' ? w('ride') : (FEED_LANGS[L] === 'ar' && feedText(r.title_ar)) || feedText(r.title) || w(kind);
  const day = String(r.date || '').slice(0, 10), url = `${origin}/?ev=${openEv(r)}&session=${encodeURIComponent(id)}`;
  const ti = OPEN_WORDS.title[L].replace('{0}', () => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? `${name} · ${feedDay(day, FEED_LANGS[L])}` : name));
  return { uid: `opens-${id}@micromobility.sa`, st: icsStamp(ms), en: icsStamp(ms + 9e5), endMs: ms + 9e5, ti, lo: '', de: url, url, alarms: ['PT0M', '-PT10M'] };
}

// ── A date's booking opening (the customer round, 2026-11-19, item 2: "On a date that isn't open yet, one tap adds the
// opening time to the rider's calendar with an alarm") ─────────────────────────────────────────────────────────────────
// POST o=<session id>, w=m (a member's opening) or a (everyone's), l=<language>: what an iPhone gets from the Remind me
// pop-up (_ormCal in app.src.html; any other phone saves the page's own file, the same lines). No account is needed, so
// nothing the page sent is written into the file: the name, the date and the opening come from session_opening
// (migration 20261119600200), which answers only for an ungated date that is not open yet ('none', 'open' otherwise),
// and the words are OPEN_WORDS and FEED_WORDS. Metered per caller with the calendar address's own gate.
// A refusal (a date that opened meanwhile, one called off, a bad id, the meter, the database out of reach) is never a page
// of English: a 303 back to the booking app, on that date when the database named its kind (/?ev=<event>&session=<id>),
// else its front page, which then says what holds in the rider's language.
// One event at the opening, 15 minutes, an alarm then and ten minutes before, UID opens-<session>, the URL and the
// description the booking app's link to that date on Reserve.
export const OPEN_WORDS = {
  // the app's string ormIcsT, in FEED_LANGS order (tests/open-reminders.spec.ts holds them equal)
  title: ['Booking opens: {0}', 'يفتح الحجز: {0}', 'Ouverture des réservations : {0}', 'Abren las reservas: {0}', 'Abertura das reservas: {0}', 'بکنگ کھلے گی: {0}', 'बुकिंग खुलेगी: {0}', 'Magbubukas ang booking: {0}', 'बुकिङ खुल्छ: {0}', 'বুকিং খুলবে: {0}', 'Tempahan dibuka: {0}', 'Buchung öffnet: {0}', 'Pemesanan dibuka: {0}', '予約受付開始：{0}', 'Бронирование откроется: {0}', '预订开放：{0}'],
};
// A session id is its date, a kind's mark and a number when a date holds two of a kind (app.src.html _sessIdSuffix, the
// editor's "-2", staff_move_session's "-n"; older ones carry other marks, "-ws", "-ah"): letters, digits and dashes.
const OPEN_ID = /^[A-Za-z0-9][A-Za-z0-9-]{0,47}$/;
// The event card a date lives under, as the app's _evOf reads it (a Petromin night opens under Experiences).
function openEv(r) {
  const k = String(r.rk || ''), comm = r.ek === 'community' && k !== 'snd96';
  if (k === 'snd96') return 'snd96';
  if (!comm) return 'jcc';
  return ['event', 'workshop', 'runher', 'vlap', 'arena', 'blood', 'testride'].includes(k) ? k : 'community';
}
async function openingIcs(request, env, form) {
  const id = String(form.get('o') || '').slice(0, 64), li = FEED_LANGS.indexOf(String(form.get('l') || '')), L = li < 0 ? 0 : li;
  const origin = new URL(request.url).origin;
  const back = (r) => new Response(null, { status: 303, headers: { location: r && typeof r === 'object' && 'ek' in r ? `${origin}/?ev=${openEv(r)}&session=${encodeURIComponent(id)}` : `${origin}/`, 'cache-control': 'no-store' } });
  if (!OPEN_ID.test(id)) return back(null);
  const now = Date.now();
  if (!feedGate(request.headers.get('cf-connecting-ip') || 'unknown', now, _openBy, OPEN_MAX)) return back(null);
  const SUPA = env.SUPABASE_URL || 'https://qpffkzmsfyilicwcsszz.supabase.co';
  const ANON = env.SUPABASE_ANON_KEY;
  if (!ANON) return back(null);
  let d;
  try {
    const r = await fetchT(`${SUPA}/rest/v1/rpc/session_opening`, {
      method: 'POST',
      headers: { apikey: ANON, ...keyAuth(ANON), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_session: id, p_member: form.get('w') === 'm' }),
    });
    if (!r.ok) return back(null);
    d = await r.json();
  } catch { return back(null); }
  if (!d || d.ok !== true) return back(d);
  const ms = Date.parse(d.at || ''), day = String(d.date || '').slice(0, 10);
  if (!isFinite(ms) || ms <= now || String(d.id) !== id || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return back(d);
  const w = (k) => { const row = FEED_WORDS[k] || ['']; return row[L] || row[0]; };
  const kind = feedKind(d), name = kind === 'jcc' ? w('ride') : (FEED_LANGS[L] === 'ar' && feedText(d.title_ar)) || feedText(d.title) || w(kind);
  const ti = OPEN_WORDS.title[L].replace('{0}', () => name), url = `${origin}/?ev=${openEv(d)}&session=${encodeURIComponent(id)}`;
  const body = icsBody({ uid: `opens-${id}@micromobility.sa`, st: icsStamp(ms), en: icsStamp(ms + 15 * 60000), ti, de: url, al: ti, url, alarms: ['PT0M', '-PT10M'] });
  return new Response(body, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `inline; filename="micromobility-opens-${day.replace(/-/g, '')}.ics"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
