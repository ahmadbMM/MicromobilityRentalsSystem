// Generates a signed Apple Wallet pass (.pkpass) for a booking: POST /api/wallet-pass.
//
// THE SOURCE. functions/api/wallet-pass.js is built from this file, pass-images.js and sign.js by
// `npm run build:wallet` (esbuild) and committed; CI refuses a stale build. Until 2026-09-27 the
// bundle had been hand-edited for months and this file was behind it; the bundle's own code was
// brought back here, and node-forge (1.1 MB of it, with three open advisories) went: WebCrypto
// signs and hashes, sign.js reads the credentials and writes the CMS signature.
//
// Activates only when the Pass Type certificate is configured as Cloudflare Pages env vars;
// until then it returns 501 and the client hides the "Add to Apple Wallet" button.
//
// Credentials, either form (encrypted env vars):
//   APPLE_PASS_CERT_PEM + APPLE_PASS_KEY_PEM   - the certificate and its PKCS#8 (or PKCS#1) key as
//                                               PEM (APPLE_PASS_KEY_PASSWORD if the key PEM is
//                                               encrypted). Opens in a millisecond; preferred.
//   APPLE_PASS_P12_BASE64 + APPLE_PASS_P12_PASSWORD - the .p12 as Keychain Access exports it,
//                                               base64. Keychain's ciphers (3DES, RC2-40, the
//                                               SHA-1 KDF) take ~1 s to open on a cold start.
//   To convert:  openssl pkcs12 -in pass.p12 -nokeys -clcerts | openssl x509        (the cert PEM)
//                openssl pkcs12 -in pass.p12 -nocerts -nodes | openssl pkcs8 -topk8 -nocrypt  (the key PEM)
//   APPLE_PASS_TYPE_ID      - e.g. pass.sa.micromobility.booking
//   APPLE_TEAM_ID           - the Apple team id
//   SUPABASE_URL / SUPABASE_ANON_KEY - already set for the other functions
//
// GET /api/wallet-pass?selftest signs a fixed manifest and answers { ok }, so a deploy can be
// checked without a booking. Since 2026-10-05 the certificate it used (where it was read from, its
// name and expiry) goes to the function's log, not into the public answer, and the signature is no
// longer handed out; a per-isolate limit keeps the signing from being run in a loop.
//
// Security: never trusts client-supplied booking data. It re-reads the booking through the
// token-checked my_bookings RPC using the caller's own customer id + session token, so a user
// can only ever mint a pass for a booking they actually own.

import { zipSync } from 'fflate';
import { PASS_IMAGES, RIDE_IMAGES } from './pass-images.js';
import { WWDR_G4_B64 } from './wwdr-g4.js';
import { fmtDayLong, fmtDayShort, fmtMonth, fmtSar, fmtTime, lprojFiles, passLang, tr } from './pass-i18n.js';
import { b64ToBytes, certPemToDer, importSigner, keyPemToPkcs8, openP12, sha1hex, signDetached } from './sign.js';

// A legacy key is a token and goes in Authorization too; a publishable or secret key (sb_...) goes in apikey alone (2026-12-26).
const keyAuth = (k) => (String(k).startsWith('eyJ') ? { Authorization: `Bearer ${k}` } : {});
const SUPA_DEFAULT = "https://qpffkzmsfyilicwcsszz.supabase.co";
const DIRECTIONS = "https://maps.app.goo.gl/zJLjmiaJgfJDKQwY7";
export async function onRequestPost(context) {
  const { request, env } = context;
  const passTypeId = env.APPLE_PASS_TYPE_ID;
  const teamId = env.APPLE_TEAM_ID;
  if (!configured(env) || !passTypeId || !teamId) {
    return json({ ok: false, skipped: "wallet not configured" }, 501);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "bad body" }, 400);
  }
  // The database's own call (mm-wpass, 20261228130000): tell Apple which passes changed.
  if (body && body.drain === true) return drainPasses(request, env, passTypeId);
  // A Petromin registration (the form at micromobility.sa/petromin, 2026-11-11) has no account behind it: its
  // pass is read through rider_lookup instead (petrominPass, below).
  if (body && body.petromin && typeof body.petromin === "object") return petrominPass(request, body.petromin, env, passTypeId, teamId);
  // A store order collected at the showroom (the website's order page, 2026-11-18, N02) has its own key and no account
  // behind it either: its pass is read through store_order_pass (storeOrderPass, below).
  if (body && body.storeOrder && typeof body.storeOrder === "object") return storeOrderPass(request, body.storeOrder, env, passTypeId, teamId);
  // A community member's standing card (2026-12-25): no booking, the account's own sign-in.
  if (body && body.member === true) return memberPass(request, body, env, passTypeId, teamId);
  const { customerId, token, bookingId } = body || {};
  if (!customerId || !token || !bookingId) return json({ ok: false, error: "missing fields" }, 400);
  // the rider's language in the app (2026-12-09): what en.lproj carries, so an iPhone set to English shows the rider's own
  const lang = passLang(body && body.lang);
  const groupIds = Array.isArray(body && body.groupIds) ? body.groupIds.filter((x2) => typeof x2 === "string").slice(0, 50) : [];
  const SUPA = env.SUPABASE_URL || SUPA_DEFAULT;
  const ANON = env.SUPABASE_ANON_KEY;
  if (!ANON) return json({ ok: false, error: "no anon key" }, 500);
  // This booking and its party only, not the rider's whole history (full review 2026-12-22, perf-egress-9)
  const want = [bookingId, ...groupIds];
  const only = want.every((x) => /^[A-Za-z0-9._-]{1,64}$/.test(String(x))) ? `?id=in.(${want.map(encodeURIComponent).join(",")})` : "";
  const rpc = await fetch(`${SUPA}/rest/v1/rpc/my_bookings${only}`, {
    method: "POST",
    headers: { apikey: ANON, ...keyAuth(ANON), "Content-Type": "application/json" },
    body: JSON.stringify({ p_id: customerId, p_token: token })
  });
  if (!rpc.ok) return json({ ok: false, error: "lookup failed" }, 502);
  const rows = await rpc.json();
  let b = Array.isArray(rows) ? rows.find((r) => r.id === bookingId) : null;
  if (!b) return json({ ok: false, error: "not found" }, 404);
  // The party is the rider's own bookings on THIS ride that are still live: the ids come from the
  // device, and a stale or edited list put another night's booking, or a cancelled one, on the
  // pass - in its rider count, its bike types and its price.
  const _off = (r) => ["cancelled", "noshow", "removed"].includes(String(r.status || ""));
  // A waitlisted seat holds no place: it is not printed as one, in the count, the numbers or the TOTAL, and a
  // waitlisted booking alone gets no pass (the app's !_wl gate). The card may name a waitlisted member as its
  // first booking, so a party that holds a place is issued on that one instead (bug hunt 2026-10-28).
  const _wl = (r) => String(r.status || "") === "waitlist";
  let group = groupIds.length ? rows.filter((r) => groupIds.includes(r.id) && r.session_id === b.session_id && (r.id === b.id || (!_off(r) && !_wl(r)))) : [b];
  if (!group.some((r) => r.id === b.id)) group = [b];
  if (_wl(b)) {
    const held = group.find((r) => !_wl(r));
    if (!held) return json({ ok: false, error: "waitlisted" }, 409);
    b = held;
    group = group.filter((r) => !_wl(r));
  }
  // The booking rows carry no session times - queue_entries holds the date and the day, not
  // the clock - so the pass had none, and every pass expired at midnight. Read the session
  // itself, through the same door the rider's own app uses: list_sessions answers with what
  // THIS customer may see, so a tag-gated ride still resolves and nothing else leaks.
  // PostgREST filters a set-returning RPC like a table, so asking for the one id brings back
  // that row alone instead of every session ever run - egress is metered, and a pass needs one.
  // The find() below still picks by id, so the answer is right even if the filter were ignored.
  let sess = null;
  // A read that failed (an error, a timeout, an answer that is not a list) is not a session that is gone: without it the
  // pass was drawn as a circuit bike ride (_rideOf(null)) for a yoga or pool booking, and a pass may never be updated.
  // Refused, so the rider's next tap gets the right one (bug hunt 2026-11-18).
  let sessRead = false;
  if (b.session_id != null) {
    try {
      const sr = await fetch(`${SUPA}/rest/v1/rpc/list_sessions?id=eq.${encodeURIComponent(b.session_id)}`, {
        method: "POST",
        headers: { apikey: ANON, ...keyAuth(ANON), "Content-Type": "application/json" },
        body: JSON.stringify({ p_id: customerId, p_token: token })
      });
      if (sr.ok) {
        const all = await sr.json();
        if (Array.isArray(all)) { sessRead = true; sess = all.find((x) => x && x.id === b.session_id) || null; }
      }
    } catch (e) { /* refused below */ }
    if (!sessRead) return json({ ok: false, error: "session unavailable" }, 503);
  }
  // The kinds the app gives no pass (its _walletOk): the T100 race registration is not a pass to the race, and the
  // Arena race, the KAUST bus and the Build Up Race have no pass of their own (they were drawn as a Saturday ride). Asked for directly,
  // they are refused here too (full review 2026-12-22).
  if (sess && sess.event_kind === "community" && NO_PASS[sess.ride_kind]) return json({ ok: false, error: "no pass" }, 409);
  // A donor's pass names their blood type, as their booking card does; a visitor's names none (blood_role, 20261105140000).
  // These reads do not depend on each other: they run together, after the approval check below (full review 2026-12-22).
  const readBlood = async () => {
    let bloodType = "";
    if (!(_rideOf(sess) === "blood" && b.blood_role !== "visitor")) return bloodType;
    try {
      const tr = await fetch(`${SUPA}/rest/v1/rpc/customer_blood_type`, {
        method: "POST",
        headers: { apikey: ANON, ...keyAuth(ANON), "Content-Type": "application/json" },
        body: JSON.stringify({ p_id: customerId, p_token: token })
      });
      if (tr.ok) { const v = await tr.json(); if (typeof v === "string") bloodType = v; }
    } catch (e) { /* the pass is still worth issuing without it */ }
    return bloodType;
  };
  // A Saturday Social Ride's pass is green for a community member (the user, 2026-11-29: "even make it green on apple pass
  // booking cards"), as the app's code is (_qrTone). Asked of the members gate itself (community_member, token-checked, a
  // bare boolean); no answer is not a member, and the pass keeps the ride's usual white.
  const readMember = async () => {
    let member = false;
    if (_rideOf(sess) !== "saturday") return member;
    try {
      const mr = await fetch(`${SUPA}/rest/v1/rpc/community_member`, {
        method: "POST",
        headers: { apikey: ANON, ...keyAuth(ANON), "Content-Type": "application/json" },
        body: JSON.stringify({ p_id: customerId, p_token: token })
      });
      if (mr.ok) member = (await mr.json()) === true;
    } catch (e) { /* the usual pass */ }
    return member;
  };
  // Every booking the rider has on this session, a cancelled seat too, for the serial below: the first read names only the
  // seats the device sent, which are the live ones, so a party whose first seat was cancelled got a new serial and a second
  // pass beside the old one (review 2026-12-25). Three columns of one session; no answer leaves the rows in hand.
  const readMine = async () => {
    if (!only || b.session_id == null) return rows;
    try {
      const r = await fetch(`${SUPA}/rest/v1/rpc/my_bookings?session_id=eq.${encodeURIComponent(b.session_id)}&select=id,session_id,registered_at`, {
        method: "POST",
        headers: { apikey: ANON, ...keyAuth(ANON), "Content-Type": "application/json" },
        body: JSON.stringify({ p_id: customerId, p_token: token })
      });
      if (r.ok) { const v = await r.json(); if (Array.isArray(v) && v.length) return v; }
    } catch (e) { /* the rows in hand */ }
    return rows;
  };
  // A ride staff approve: the app offers the pass only once the rider is approved AND the list
  // is published (_walletOk), and its QR carries no queue number (bookingRef). The server has to
  // hold the same line, or a rider asking here directly gets a signed ticket - queue number and
  // all - for a place they have not been given. A booking that carries an approval state but
  // whose session could not be read cannot be checked, so it is not issued either.
  const approvalRide = sess ? _isApprovalRide(sess) : b.approval != null;
  if (approvalRide) {
    if (!sess) return json({ ok: false, error: "session unavailable" }, 503);
    // A partner's booking (queue_entries.partner, partner_book, 20261017120000) is confirmed when it
    // is made: it needs no Publish (the owner, 2026-10-17).
    if (b.approval !== "approved" || !(_commPublished(sess) || b.partner)) return json({ ok: false, error: "not confirmed" }, 409);
    group = group.filter((r) => r.approval === "approved");
  }
  // The add-ons are read here, off the bookings themselves and the shop's own prices: the list the
  // device sends (body.addons) is ignored, or a rider could print any add-on and any TOTAL on a
  // signed pass. When they cannot be read, the pass names none and shows no TOTAL rather than a
  // wrong one.
  const [bloodType, member, mine, { addons, known: addonsKnown }, lockers] = await Promise.all([readBlood(), readMember(), readMine(), _serverAddons(SUPA, ANON, group),
    _serverLockers(SUPA, { apikey: ANON, ...keyAuth(ANON), "Content-Type": "application/json" }, customerId, token, group, String(b.session_date || "").slice(0, 10))]);
  try {
    // The serial is the rider's first booking on this session, whatever its status: it stays the same when a party's
    // first rider is cancelled or a seat is added, so a fresh download replaces the pass already in Wallet instead of
    // adding a second one beside it (2026-12-09). First by when it was made (registered_at), the id only breaking a tie:
    // ids begin with random characters, so the lowest id was often a seat added later (full review 2026-12-22).
    const _made = (r) => { const t = Date.parse(r.registered_at || ""); return Number.isFinite(t) ? t : Infinity; };
    const serial = b.session_id != null ? String((mine.filter((r) => r && r.session_id === b.session_id && r.id)
      .sort((x, y) => (_made(x) - _made(y)) || (String(x.id) < String(y.id) ? -1 : String(x.id) > String(y.id) ? 1 : 0))[0] || b).id) : b.id;
    const live = await _issue(request, env, { p_kind: "booking", p_serial: String(serial), p_id: customerId, p_token: token, p_ref: { booking: String(b.id) }, p_lang: lang });
    const pkpass = await buildPkpass(b, { live, signer: await getSigner(env), passTypeId, teamId, addons, addonsKnown, group, sess, approvalRide, bloodType, lockers, member, lang, serial });
    return new Response(pkpass, {
      headers: {
        "Content-Type": "application/vnd.apple.pkpass",
        // Named by the booking ref, not the queue number: on a ride staff approve the number is
        // never the rider's to see, and a file name is somewhere they would see it.
        "Content-Disposition": `attachment; filename="booking-${String(b.id || "").slice(0, 6)}.pkpass"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (e) {
    // The detail (a p12 password, a failed certificate fetch) is for the logs, not the rider's toast.
    console.error("wallet-pass: sign failed", (e && e.stack) || e);
    return json({ ok: false, error: "sign failed" }, 500);
  }
}
async function buildPkpass(b, cfg) {
  const sess = cfg.sess || null;
  const ride = _rideOf(sess);
  const bloodVis = ride === "blood" && b.blood_role === "visitor";
  const satMember = ride === "saturday" && cfg.member === true;
  // The pass in English (pass.json) and its words in the other ten languages (<lang>.lproj/pass.strings, 2026-12-09)
  const { pass, files } = lprojFiles((lang) => _bookingPass(b, cfg, lang), passLang(cfg.lang));
  // A ride with art of its own replaces only the files it names; the icon stays MicroMobility.
  // a member's Saturday pass: the green field with the brand's own art (its green strip and mark read on green; the ride's
  // dawn strip fades to white under the fields, where the white type would vanish)
  return _seal(pass, { ...PASS_IMAGES, ...(satMember ? {} : RIDE_IMAGES[bloodVis ? "blood_visitor" : ride] || {}), ...files }, cfg.signer, cfg.live);
}
// Where a kind meets when staff named no place (the app's _sessLoc): the KAUST race at its beach, an unplaced Run for Her
// at the Yacht Club, the circuit's own kinds at the circuit. Anything else (the pool, T100, yoga, paint, the Farm House)
// has no place the pass can know: it names none, pins none and gives no directions rather than the circuit's (2026-12-09).
const DEFAULT_LOC = { ktri: "KAUST Urban Beach", runher: "JYC", jcc: "JCC", snd96: "JCC", saturday: "JCC", wed: "JCC", fri: "JCC", event: "JCC", vlap: "JCC", defe5k: "JCC", blood: "JCC", petromin: "JCC" };
const VENUES = { JCC: "Jeddah Corniche Circuit", JYC: "Jeddah Yacht Club" };
// The kinds Siri and Maps suggestions file as sport (semantics.eventType); the rest stay generic.
const SPORT = { jcc: true, snd96: true, saturday: true, wed: true, fri: true, petromin: true, dukan: true, swim: true, workshop: true, runher: true, vlap: true, defe5k: true, ktri: true, yoga: true };
// Strips whose art fills the right end (the dawn, the route, the sun, the splashes, the flag): one primary field, so no
// text runs over the art; the name moves to the row below (as the donor's pass always did).
const BUSY_ART = { saturday: true, wed: true, fri: true, runher: true, yoga: true, ktri: true, paint: true, farm: true, vlap: true, defe5k: true, petromin: true, dukan: true };
// The booking's pass in one language: every word through T, every time and date through the language's own clock.
function _bookingPass(b, cfg, lang) {
  const T = (s, ...a) => tr(lang, s, ...a);
  const hm = (min) => fmtTime(lang, min);
  const group = Array.isArray(cfg.group) && cfg.group.length ? cfg.group : [b];
  const single = group.length === 1;
  const ref6 = b.id ? String(b.id).slice(0, 6) : "";
  const sess = cfg.sess || null;
  const ride = _rideOf(sess);
  const isBlood = ride === "blood", bloodVis = isBlood && b.blood_role === "visitor";
  const satMember = ride === "saturday" && cfg.member === true;
  const skin = (bloodVis ? RIDES.blood_visitor : satMember ? RIDES.saturday_member : RIDES[ride]) || RIDES.jcc;
  // A ride staff approve never shows a rider their place in the order - not on the app's card,
  // not in its QR code - and the pass is the same ticket. It names the ride where the number
  // goes, and its code carries the ref alone (the desk scanner reads both forms, like the app's
  // bookingRef). Without the session to ask, a booking that carries an approval verdict is
  // taken to be one of those rides: hiding a number wrongly costs less than showing one.
  // onRequestPost has already decided (cfg.approvalRide, from _isApprovalRide) when it could.
  const approvalNoNum = cfg.approvalRide != null ? !!cfg.approvalRide : sess
    ? sess.event_kind === "community" && sess.ride_kind !== "snd96" && sess.needs_approval !== false
    : b.approval != null && b.approval !== "";
  // A Saturday Social Ride's list once it is published (the owner, 2026-10-25; the app's _satNumOk): a rider
  // on it sees the booking number, as on the app's card. The code keeps carrying the ref alone, as bookingRef.
  const satNum = approvalNoNum && ride === "saturday" && _commPublished(sess) && group.every((r) => r.approval === "approved" && !r.partner && r.status !== "waitlist");
  const hideNum = approvalNoNum && !satNum;
  const primaryNum = !approvalNoNum && b.queue_num != null ? String(b.queue_num) : "";
  // The booking reference: what the QR carries, what the app prints under its code, and (2026-12-09) the barcode's text,
  // so the desk can type it in when the camera cannot read the phone.
  const barcodeMsg = ["MMC", primaryNum, ref6].filter(Boolean).join("-");
  const nums = group.map((r) => r.queue_num != null ? Number(r.queue_num) : null).filter((n) => n != null).sort((a, c) => a - c);
  const isoDay = /^\d{4}-\d{2}-\d{2}/.test(String(b.session_date || "")) ? String(b.session_date).slice(0, 10) : "";
  const shortWhen = fmtDayShort(lang, isoDay) || _shortWhen(b.session_day, b.session_date);
  const longWhen = fmtDayLong(lang, isoDay) || `${b.session_day || ""} ${b.session_date || ""}`.trim();
  const clock = _sessTimes(sess);
  const collectStr = clock ? hm(clock.collectMin) : "";
  const startStr = clock ? hm(clock.startMin) : "";
  const rideName = (sess && sess.title) || skin.venue;
  const numsDisplay = hideNum ? rideName : _numsDisplay(nums) || (b.queue_num != null ? `#${b.queue_num}` : rideName);
  const dates = _sessionDates(b, clock);
  // A booking that is over, or was called off, must not read as a live ticket. Nothing can
  // take a pass off a phone - only the rider can delete one - but a pass built for a booking
  // that is no longer live is marked void, so it shows as void rather than as a ticket.
  const dead = cfg.voided === true || ["done", "cancelled", "noshow", "removed"].includes(String(b.status || ""));
  // A run has runners, a start and a distance (queue_entries.run_km), not riders and a bike; the
  // Victory Lap has athletes (the app's vlNumLabel), and every other session with no bike has
  // participants: nothing on a session that is not a bike ride talks about riding or a bike
  // (the owner, 2026-10-18: "make sure all non-cycling related sessions dont include anything about
  // cycling anywhere").
  const isRun = ride === "runher" || ride === "defe5k";
  const isRace = ride === "vlap" || ride === "ktri";
  const bikeRide = _needsBike(ride);
  // a ride where no bike is handed out (the Friday Ride: the riders bring their own) is still a ride
  const isRide = _isRide(ride);
  const who = _people(ride);
  const ridersValue = single ? b.name || "" : T(`{0} ${who.many.toLowerCase()}`, group.length);
  // A ride with no bike (the pool, T100, an event) books its seats as type 'None', and 'Any' is a
  // staff-only choice: neither is a bike to print ("BIKE: None" on a pool session's pass). The Google
  // pass leaves both out the same way.
  const types = !bikeRide ? [] : [...new Set(group.map((r) => _bikeLabel(r.type_preference)).filter((x) => x && x !== "None" && x !== "Any"))];
  const bikeType = types.length === 1 ? T(types[0]) : types.length > 1 ? T("Mixed") : "";
  const addons = Array.isArray(cfg.addons) ? cfg.addons : [];
  const rentalSum = group.reduce((s, r) => s + (r.price != null && r.price !== "" && !Number.isNaN(+r.price) ? +r.price : 0), 0);
  const addonSum = addons.reduce((s, a) => s + (Number(a.p) || 0), 0);
  const grand = Math.round((rentalSum + addonSum) * 100) / 100;
  const priceStr = cfg.addonsKnown !== false && (rentalSum || addonSum) ? fmtSar(lang, grand) : "";
  // "Pay at the booth" only where something is owed, as the app's ticket says it: not on a free ride
  // (a community ride without paid_ride - the owner, 2026-10-06), not once every booking is paid, and
  // not when every price is a known zero with no add-ons.
  const freeRide = !!sess && _isCommunity(sess) && !sess.paid_ride;
  const allPaid = group.every((r) => r.paid === true);
  const zero = cfg.addonsKnown !== false && !addonSum && group.every((r) => r.price != null && r.price !== "" && +r.price === 0);
  const owes = !freeRide && !allPaid && !zero;
  // The KAUST Triathlon (2026-11-22): its start is the member's own race (queue_entries.tri_race), not the session's
  // reporting time, and it is printed on the 12-hour clock like every other time (it printed "06:30").
  const triRace = ride === "ktri" ? KTRI_RACES[b.tri_race] || null : null;
  const triStart = triRace ? hm(_pmMin(triRace[1])) : "";
  // The Victory Lap (2026-12-25): the athlete's race and division (queue_entries.vl) on the front, the team's code on the back.
  const vl = ride === "vlap" && b.vl && typeof b.vl === "object" ? b.vl : null;
  const vlRace = vl && VL_RACES[vl.race] ? [VL_RACES[vl.race], _vlDivName(vl.div, sess)].filter(Boolean).map((x) => T(x)).join(" \u00b7 ") : "";
  const vlTeam = vl && ["wd", "md", "xd"].includes(vl.race) && vl.team ? String(vl.team).slice(0, 20) : "";
  // The number leads: it is what the desk asks for. QUEUE is the bike desk's word; a session with no bike has a booking
  // number, a run a runner's, a race an athlete's.
  const numLabel = isBlood ? (bloodVis ? "VISITOR NO." : "DONOR NO.") : hideNum ? _whatLabel(ride) : satNum ? (single ? "BOOKING NO." : "BOOKING NUMBERS")
    : isRun ? "RUNNER NO." : isRace ? "ATHLETE NO." : bikeRide ? (single ? "QUEUE" : "QUEUE NUMBERS") : single ? "BOOKING NO." : "BOOKING NUMBERS";
  const primary = [{ key: "queue", label: T(numLabel), value: numsDisplay }];
  const secondary = [];
  // The name beside the number; on a strip whose art fills the right end, on the row below, so no text runs over the art.
  const nameField = ridersValue ? { key: "riders", label: isBlood ? T("NAME") : T((single ? who.one : who.many).toUpperCase()), value: ridersValue } : null;
  if (nameField) (isBlood || BUSY_ART[ride] ? secondary : primary).push(nameField);
  // Every time once (2026-12-09, the lead): a ride that gathers puts its gathering time, the time to turn up, in the header
  // (GATHERING; the Farm House's ARRIVAL), and the front keeps when it starts; any other kind puts its start in the header
  // and the front keeps only what the header does not say (bike collection, report time, the end).
  const gathers = _gathersTime(sess) && !!collectStr;
  if (collectStr && !gathers) secondary.push({
    key: "collect",
    label: T(ride === "ktri" ? "REPORT BY" : bikeRide ? "BIKE COLLECTION" : "ARRIVE BY"),
    value: collectStr,
  });
  if (gathers && startStr) secondary.push({ key: "start", label: T(ride === "farm" ? "DINNER" : isRun ? "RUN STARTS" : isRace ? "RACE STARTS" : isRide ? "RIDE STARTS" : "STARTS"), value: startStr });
  // the end, where the session has one of its own (not a bike night: its end is on the back)
  if (!bikeRide && !gathers && ride !== "ktri" && clock && clock.endMin != null && secondary.length < 4) secondary.push({ key: "end", label: T("ENDS"), value: hm(clock.endMin) });
  const auxiliary = [];
  if (ride === "yoga") auxiliary.push({ key: "bring", label: T("BRING"), value: T("Yoga mat") });
  if (vlRace) auxiliary.push({ key: "race", label: T("YOUR RACE"), value: vlRace });
  if (triRace) auxiliary.push({ key: "race", label: T("YOUR RACE"), value: T(triRace[0]) });
  if (ride === "ktri" && b.type_preference && b.type_preference !== "None") auxiliary.push({ key: "bike", label: T("BIKE"), value: b.type_preference === "Own" ? T("Own bike") : T(_bikeLabel(b.type_preference)) + (b.size ? " " + b.size : "") });
  // A donor's blood type is health data: on the back only, never on the front the lock screen shows (2026-12-09).
  if (bikeType) auxiliary.push({ key: "bike", label: T("BIKE"), value: bikeType });
  if (isRun && (b.run_km === 3 || b.run_km === 5)) auxiliary.push({ key: "distance", label: T("DISTANCE"), value: T("{0} km", b.run_km) });
  if (priceStr) auxiliary.push({ key: "total", label: T("TOTAL"), value: priceStr });
  const ridersBack = single ? [] : [{
    key: "riders_list",
    label: T(who.many),
    value: group.slice().sort((a, c) => (a.queue_num || 0) - (c.queue_num || 0)).map((r) => {
      const bike = bikeRide ? _bikeLabel(r.type_preference) : "";
      return `${hideNum || r.queue_num == null ? "" : `#${r.queue_num} `}${r.name || ""}${bike && bike !== "None" && bike !== "Any" ? " - " + T(bike) : ""}`.trim();
    }).join("\n")
  }];
  const lockers = Array.isArray(cfg.lockers) ? cfg.lockers : [];
  const lockerCodes = lockers.map((l) => l.code).filter(Boolean);
  if (lockerCodes.length && auxiliary.length < 4) auxiliary.push({ key: "locker", label: T(lockerCodes.length > 1 ? "LOCKERS" : "LOCKER"), value: lockerCodes.join(", ") });
  const lockersBack = lockers.length ? [{ key: "lockers", label: T(lockers.length > 1 ? "Lockers" : "Locker"), value: lockers.map((l) => _lockerLine(l, lang)).join("\n") }] : [];
  const addonsBack = addons.length ? [{ key: "addons", label: T("Add-ons"), value: addons.map((a) => `${a.n}${a.q > 1 ? " x" + a.q : ""} - ${fmtSar(lang, a.p)}`).join("\n") }] : [];
  // Where the session meets (2026-12-09: the right place on every pass). A Saturday ride whose breakfast spot is told at a
  // time staff chose (sessions.reveal_at, 2026-10-06) names a meeting point and nothing more until then. A point staff
  // placed on the map (meet_lat / meet_lng, named by meet_name) or a link of its own is the place; else the place staff
  // named (sessions.location), else the kind's own (DEFAULT_LOC). Directions open the session's own link, a map at its
  // point, or the circuit's link at the circuit; a place the pass cannot find has none (it gave the circuit's before).
  // A point staff placed on the map is not held back before the reveal (list_sessions shows it at once): it keeps its
  // directions and its name (full review 2026-12-22).
  const coords = _meetCoords(sess, isRide);
  const meetHeld = !!_revealAhead(sess) && !/^https:\/\//.test(String((sess && sess.meet_url) || "")) && !coords;
  const ownUrl = !meetHeld && /^https:\/\//.test(String((sess && sess.meet_url) || "")) ? String(sess.meet_url) : "";
  const locRaw = String((sess && sess.location) || "").trim();
  const loc = locRaw || DEFAULT_LOC[ride] || "";
  const atCircuit = loc.toUpperCase() === "JCC";
  const meetName = coords && sess && String(sess.meet_name || "").replace(/\s+/g, " ").trim().slice(0, 80);
  // a ride that meets at a point (the Saturday, Wednesday and Friday rides, or a session with no place of its own) is "Meeting point"
  const atPoint = !locRaw || approvalNoNum || ride === "wed" || ride === "fri" || ride === "tyouth";
  const venueEn = meetHeld ? "Meeting point" : meetName ? meetName : (coords || ownUrl) && atPoint ? "Meeting point" : VENUES[loc.toUpperCase()] || loc;
  const venue = venueEn ? T(venueEn) : "";
  const dirUrl = meetHeld ? "" : ownUrl || (coords ? `https://maps.apple.com/?ll=${coords.lat},${coords.lng}&q=${encodeURIComponent(meetName || "Meeting point")}` : "") || (atCircuit ? DIRECTIONS : "");
  const place = coords || (meetHeld ? null : _meetPlace(sess, isRide, !atCircuit));
  const sessTime = clock ? (clock.endMin != null ? `${startStr} - ${hm(clock.endMin)}` : startStr) : String(b.session_time || "");
  // the header's time: the gathering for a ride that gathers (when to turn up), else the start (the KAUST race's own)
  const headTime = gathers ? { label: ride === "farm" ? "ARRIVAL" : "GATHERING", value: collectStr } : { label: "STARTS", value: ride === "ktri" ? triStart : startStr };
  const leaves = isRun ? "the run starts at {0}" : isRace ? "the race starts at {0}" : isRide ? "the ride leaves at {0}" : "it starts at {0}";
  const pass = {
    formatVersion: 1,
    passTypeIdentifier: cfg.passTypeId,
    teamIdentifier: cfg.teamId,
    // One pass per rider per session (2026-12-09): onRequestPost names the serial after the rider's first booking on the
    // session of any status, so a party whose first rider is cancelled replaces its pass instead of adding a second one.
    serialNumber: String(cfg.serial || b.id),
    // the rider's passes for one session file together in Wallet
    ...b.session_id != null ? { groupingIdentifier: `mm-${b.session_id}` } : {},
    organizationName: "MicroMobility",
    description: isBlood ? T(bloodVis ? "Visitor {0} - {1}" : "Donor {0} - {1}", numsDisplay, rideName) : hideNum ? T("Booking - {0}", rideName) : T("Booking {0} - {1}", numsDisplay, rideName),
    foregroundColor: skin.fg || "rgb(242,245,242)",
    backgroundColor: skin.bg,
    labelColor: skin.label,
    sharingProhibited: true,
    // Surface on the lock screen when bikes start going out, and expire when the night ends:
    // an expired pass leaves the stack and files itself away on its own.
    ...dates ? { relevantDate: dates.collect || dates.start, expirationDate: dates.end } : {},
    // iOS 18 reads a window instead (relevantDates; the single date is reported deprecated from 18.1): from the gather
    // time, or the bike collection, to the end. Older iOS ignores it and keeps relevantDate.
    ..._relevantDates(dates && (dates.collect || dates.start), dates && dates.end),
    ...dead ? { voided: true } : {},
    barcodes: [{ format: "PKBarcodeFormatQR", message: barcodeMsg, messageEncoding: "iso-8859-1", altText: barcodeMsg }],
    // keep the legacy single-barcode field too for older iOS
    barcode: { format: "PKBarcodeFormatQR", message: barcodeMsg, messageEncoding: "iso-8859-1", altText: barcodeMsg },
    // Lock-screen relevance at the place the ride actually meets. Only the circuit's own meeting
    // point, or a custom one whose link carries coordinates, can be placed; a ride that meets
    // somewhere the pass cannot pin gets no location rather than the circuit's.
    ...place ? { locations: [{ latitude: place.lat, longitude: place.lng, relevantText: T(place.text) }] } : {},
    // Semantic tags let iOS drive Live Activities, lock-screen relevance, Siri and the event guide.
    semantics: {
      eventName: rideName,
      ...venueEn ? { venueName: venueEn } : {},
      ...place ? { venueLocation: { latitude: place.lat, longitude: place.lng } } : {},
      eventType: SPORT[ride] ? "PKEventTypeSports" : "PKEventTypeGeneric",
      confirmationNumber: barcodeMsg,
      ...priceStr && grand > 0 ? { totalPrice: { amount: String(grand), currencyCode: "SAR" } } : {},
      ...dates ? { eventStartDate: dates.start, eventEndDate: dates.end } : {}
    },
    eventTicket: {
      // The header is all a pass shows collapsed in the stack: the day and, beside it, the start (2026-12-09), so two
      // passes on one day are told apart without opening either.
      headerFields: [
        ...isBlood ? [{ key: "role", label: T("ROLE"), value: T(bloodVis ? "VISITOR" : "DONOR") }] : [],
        { key: "date", label: T("DATE"), value: shortWhen || venue || rideName },
        ...headTime.value ? [{ key: "time", label: T(headTime.label), value: headTime.value }] : []
      ],
      primaryFields: primary,
      secondaryFields: secondary,
      auxiliaryFields: auxiliary,
      backFields: [
        // The day in words and the session's own hours on the 12-hour clock: "06:00 - 06:30" read as a 30-minute ride.
        { key: "when", label: T("Session"), value: `${longWhen}${sessTime ? " \xB7 " + sessTime : ""}`.trim() },
        // A ride that gathers has no bike to collect (the header says GATHERING): the back says so too.
        ...collectStr ? [{ key: "collect_b", label: T(_gathersTime(sess) ? "Gathering" : bikeRide ? "Collect your bike" : "Arrive"), value: `${T("From {0}", collectStr)}${startStr ? ` \xB7 ${T(leaves, startStr)}` : ""}` }] : [],
        ...venue ? [{ key: "venue", label: T("Venue"), value: venue }] : [],
        // Wallet reads link markup only in attributedValue; in value it printed the raw <a> tag.
        ...dirUrl ? [{ key: "directions", label: T("Directions"), value: dirUrl, attributedValue: `<a href="${_attr(dirUrl)}">${T("Open in Maps")}</a>` }] : [],
        ...ridersBack,
        ...ride === "ktri" ? [{ key: "ktri", label: T("The race"), value: [
          ["Own", "None", "Any", ""].includes(String(b.type_preference || "")) ? "" : T("Bike collection: Sharafeyah branch, during working hours; the rental is paid there."),
          T("Register and pay for your race on the KAUST Triathlon registration website: {0}", KTRI_REG_URL),
          T("Not living at KAUST? Apply for your gate pass with the link the organisers send after you register.")].filter(Boolean).join(" ") }] : [],
        // and the club or community they answered (blood_club, 20261105150000)
        ...isBlood && b.blood_club ? [{ key: "club", label: T("Club or community"), value: String(b.blood_club) }] : [],
        ...isBlood && !bloodVis && cfg.bloodType ? [{ key: "blood_type", label: T("Blood type"), value: cfg.bloodType === "unknown" ? T("Not known") : String(cfg.bloodType) }] : [],
        ...addonsBack,
        ...lockersBack,
        ...vlTeam ? [{ key: "team", label: T("Team code"), value: vlTeam }] : [],
        // the Tee Painting Workshop says no way to pay: it is announced later (2026-11-23); the Victory Lap is paid by bank
        // transfer or with a ticket, which its booking card says, never at the booth (2026-12-25)
        ...owes && ride !== "paint" && ride !== "vlap" ? [{ key: "pay", label: T("Payment"), value: T("Pay at the booth: cash, mada or STC Pay.") }] : [],
        { key: "help", label: T("Good to know"), value: T(bikeRide ? "Show this pass on arrival. Bikes are assigned first come, first served, so arrive a little early to get the type you picked. A helmet comes free with every bike." : bloodVis ? "Show this pass at the registration desk." : isBlood ? "Show this pass at the registration desk, with your national ID or Iqama." : ride === "yoga" ? "Show this pass on arrival. Bring your yoga mat and wear comfortable clothing. All levels are welcome, no yoga experience needed." : "Show this pass on arrival.") },
        { key: "ref", label: T("Reference"), value: barcodeMsg }
      ]
    }
  };
  return pass;
}
// pass.json and the art, hashed into the manifest, the manifest signed, all of it zipped: the .pkpass.
// live: the pass's own address and secret for Apple's web service (_issue), and the serial it was first made with.
async function _seal(pass, art, signer, live) {
  if (live) {
    pass.serialNumber = live.serial;
    pass.webServiceURL = live.url;
    pass.authenticationToken = live.auth;
  }
  const files = {};
  files["pass.json"] = strBytes(JSON.stringify(pass));
  // the art as base64, decoded and hashed once per isolate (it never changes); the lproj strings files as bytes already
  const manifest = {};
  for (const [name, v] of Object.entries(art)) {
    if (typeof v === "string") { const a = await _artBytes(v); files[name] = a.bytes; manifest[name] = a.sha; }
    else files[name] = v;
  }
  for (const [name, bytes] of Object.entries(files)) if (!manifest[name]) manifest[name] = await sha1hex(bytes);
  const manifestStr = JSON.stringify(manifest);
  files["manifest.json"] = strBytes(manifestStr);
  files["signature"] = await signDetached(signer, strBytes(manifestStr), [await getWWDR()]);
  // PNGs are compressed already: stored as they are (deflating them cost about 4 ms of CPU a pass for 1.6% smaller)
  const zipped = {};
  for (const [name, bytes] of Object.entries(files)) zipped[name] = /\.png$/.test(name) ? [bytes, { level: 0 }] : bytes;
  return zipSync(zipped, { level: 6 });
}
const _art = new Map();
async function _artBytes(b64) {
  let a = _art.get(b64);
  if (!a) { const bytes = b64Bytes(b64); a = { bytes, sha: await sha1hex(bytes) }; _art.set(b64, a); }
  return a;
}
// ── A Petromin registration's pass (2026-11-11) ──────────────────────────────────────────────────────────────
// The rider registered on the form at micromobility.sa/petromin and holds no account, so there is no token to read
// a booking with. rider_lookup (20261111030000) answers the party for its booking number and the mobile it was made
// with - the proof the form's own Find my booking asks for - and counts a miss toward a lock per network address.
// The pass says what the form's ticket says: the number, the night and its hours, when bikes go out, the place, the
// company and the lead's name. No price anywhere: Petromin pays for these rides. A companion is named on the back
// alone, never on the front, where the lock screen can show it. Its code is MMP-<number>, what the desk scanner
// reads for these bookings (the app's _scanPmNo), as the form's own QR does.
// In the language the form was in (petromin.lang), and in the phone's own through the lproj strings (2026-12-09).
//
// rider_lookup's lock is keyed on the caller's address, and here the caller is this function: every rider shares
// it. Since 20261225200000 a right number and mobile is answered while that lock is on; only a miss is told to wait.
// The count here is the same: the website relays every rider's pass from its one address, so it is judged after the
// lookup and by a miss alone. Past PM_MISS_MAX misses in ten minutes a miss says "wait", never that there is no booking.
const PM_MISS_MAX = 10, PM_MISS_WINDOW_MS = 10 * 60000;
const _pmMisses = new Map();
function _pmMissCount(ip, add) {
  const now = Date.now();
  let m = _pmMisses.get(ip);
  if (m && now - m.at > PM_MISS_WINDOW_MS) { _pmMisses.delete(ip); m = null; }
  if (add) {
    if (!m) _pmMisses.set(ip, (m = { at: now, n: 0 }));
    m.n++;
    if (_pmMisses.size > 1000) _pmMisses.delete(_pmMisses.keys().next().value); // the oldest goes; the map stays small
  }
  return m ? m.n : 0;
}
async function petrominPass(request, q, env, passTypeId, teamId) {
  const no = typeof q.bookingNo === "string" ? q.bookingNo.trim() : "";
  const phone = typeof q.phone === "string" ? q.phone.trim() : "";
  const sid = typeof q.sessionId === "string" && q.sessionId.trim() ? q.sessionId.trim() : null;
  if (!no || no.length > 20 || !phone || phone.length > 30 || (sid && sid.length > 64)) return json({ ok: false, error: "missing fields" }, 400);
  const SUPA = env.SUPABASE_URL || SUPA_DEFAULT;
  const ANON = env.SUPABASE_ANON_KEY;
  if (!ANON) return json({ ok: false, error: "no anon key" }, 500);
  const ip = request.headers.get("cf-connecting-ip") || "?";
  // The caller's own address, named as storeOrderPass names it (x-mm-visitor-ip). The database believes it only beside a
  // key it knows (site_keys, 20261225110000): with MM_SITE_KEY among the Pages secrets each visitor is metered on their own,
  // without it all of them on this function's one shared address, as before (full review 2026-12-22, wallet1-1).
  const head = { apikey: ANON, ...keyAuth(ANON), "Content-Type": "application/json" };
  if (/^[0-9A-Fa-f:.]{2,45}$/.test(ip)) {
    head["x-mm-visitor-ip"] = ip;
    if (env.MM_SITE_KEY) head["x-mm-site-key"] = env.MM_SITE_KEY;
  }
  let r;
  try {
    // A Petromin invitee's I- number (micromobility.sa/petromin-invite, 2026-11-12) is a booking, read by petromin_invite_lookup.
    const inv = /^I-\d{3,6}$/i.test(no);
    const rpc = await fetch(`${SUPA}/rest/v1/rpc/${inv ? "petromin_invite_lookup" : "rider_lookup"}`, {
      method: "POST",
      headers: head,
      body: JSON.stringify(inv ? { p_invite_no: no, p_phone: phone, p_session_id: sid } : { p_booking_no: no, p_phone: phone, p_session_id: sid })
    });
    if (!rpc.ok) return json({ ok: false, error: "lookup failed" }, 502);
    r = await rpc.json();
  } catch (e) {
    return json({ ok: false, error: "lookup failed" }, 502);
  }
  // A lock on the shared address is not a missing booking: it answers 429, so the form does not tell a rider whose
  // number is right to register again, and it counts no miss here (that would only lengthen everyone's wait).
  if (r && r.ok !== true && r.error === "throttled") return json({ ok: false, error: "throttled" }, 429);
  if (!r || r.ok !== true || !r.booking_no || !r.session || typeof r.session !== "object") {
    if (_pmMissCount(ip) >= PM_MISS_MAX) return json({ ok: false, error: "rate limited" }, 429);
    _pmMissCount(ip, true);
    return json({ ok: false, error: "not found" }, 404);
  }
  try {
    const cfg = { signer: await getSigner(env), passTypeId, teamId, lang: passLang(q.lang) };
    cfg.live = await _issue(request, env, { p_kind: "petromin", p_serial: _petrominPass(r, cfg, "en").serialNumber,
      p_ref: { no: String(r.booking_no), phone, sid: String(r.session.id || "") }, p_lang: cfg.lang }, head);
    const pkpass = await buildPetrominPkpass(r, cfg);
    const file = String(r.booking_no).toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);
    return new Response(pkpass, {
      headers: {
        "Content-Type": "application/vnd.apple.pkpass",
        "Content-Disposition": `attachment; filename="${_pmText(r.company) === "Dukan" ? "dukan" : /^I-/.test(file) ? "petromin-invite" : "petromin"}-${file}.pkpass"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (e) {
    console.error("wallet-pass: sign failed", (e && e.stack) || e);
    return json({ ok: false, error: "sign failed" }, 500);
  }
}
const _pmText = (v, max = 60) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
// "2026-11-12T19:00:00+03:00" as rider_lookup writes a night's start and end (Riyadh time), else "".
const _pmIso = (v) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+03:00$/.test(String(v || "")) ? String(v) : "";
const _pmMin = (hhmm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "")); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
async function buildPetrominPkpass(r, cfg) {
  const { pass, files } = lprojFiles((lang) => _petrominPass(r, cfg, lang), passLang(cfg.lang));
  const dukan = _pmText(r.company) === "Dukan";
  return _seal(pass, { ...PASS_IMAGES, ...(dukan ? RIDE_IMAGES.dukan : RIDE_IMAGES.petromin), ...files }, cfg.signer, cfg.live);
}
function _petrominPass(r, cfg, lang) {
  const T = (s, ...a) => tr(lang, s, ...a);
  const hm = (min) => fmtTime(lang, min);
  // A Dukan employee's registration (micromobility.sa/dukan, 2026-11-12) is a Petromin night's too: Dukan's colours, mark
  // and name, never the night's own title (which names Petromin), and no bike type to arrive early for (they pick none).
  const dukan = _pmText(r.company) === "Dukan";
  const skin = dukan ? RIDES.dukan : RIDES.petromin;
  const s = r.session;
  const no = String(r.booking_no).toUpperCase();
  // An invitee's booking (I-001) is an ordinary booking on the night: its code is the ticket's own MMC-<number>-<id>, which
  // the desk scanner opens as any ticket (petromin_invite_lookup's ref); a registration's is MMP-<number>.
  const invite = /^I-\d{3,6}$/.test(no) && /^MMC-\d+-[0-9a-z]{4,8}$/i.test(String(r.ref || ""));
  const code = invite ? String(r.ref) : `MMP-${no}`;
  const riders = Array.isArray(r.riders) ? r.riders.filter((x) => x && typeof x === "object") : [];
  const count = 1 + riders.length;
  const name = _pmText(r.name), company = _pmText(r.company);
  const rideName = (!dukan && _pmText(s.title)) || skin.venue;
  const start = _pmIso(s.start), end = _pmIso(s.end);
  const day = start ? start.slice(0, 10) : "";
  const startMin = start ? _pmMin(start.slice(11, 16)) : null, endMin = end ? _pmMin(end.slice(11, 16)) : null;
  const startStr = hm(startMin);
  const hours = startStr && endMin != null ? `${startStr} - ${hm(endMin)}` : startStr;
  const collectMin = _pmMin(s.collect);
  const collectStr = hm(collectMin);
  // When bikes are handed out, on the night's own date; a night with no hand-out time surfaces at its start.
  const collectAt = collectMin != null && day ? `${day}T${String(s.collect).padStart(5, "0")}:00+03:00` : "";
  // A Petromin night names no place of its own (rider_lookup's place is null): it meets at the circuit, and only
  // there can the pass pin a spot and give directions.
  const placeRaw = _pmText(s.place, 80);
  const atCircuit = !placeRaw || placeRaw.toUpperCase() === "JCC";
  const venue = T(atCircuit ? "Jeddah Corniche Circuit" : VENUES[placeRaw.toUpperCase()] || placeRaw);
  // A registration that is no longer live is void (2026-12-09): an invitee's booking that is over or called off
  // (petromin_invite_lookup's status), or an answer that says the registration was cancelled. rider_lookup deletes a
  // cancelled party, so for those the live-update service hands Wallet this pass built with cancelled: true.
  const dead = r.cancelled === true || ["done", "cancelled", "noshow", "removed"].includes(String(r.status || ""));
  const ridersList = [{ name: r.name, type: r.type }, ...riders].map((x) => {
    const bike = _bikeLabel(x.type);
    return `${_pmText(x.name)}${bike && bike !== "None" && bike !== "Any" ? " - " + T(bike) : ""}`;
  }).join("\n");
  return {
    formatVersion: 1,
    passTypeIdentifier: cfg.passTypeId,
    teamIdentifier: cfg.teamId,
    // Numbers start again every night (P-001 each Wednesday), so the night is part of what makes the pass its own.
    serialNumber: `${dukan ? "dukan" : invite ? "pminvite" : "petromin"}-${_pmText(s.id, 64) || day}-${no}`,
    organizationName: "MicroMobility",
    description: T("Booking {0} - {1}", no, rideName),
    foregroundColor: skin.fg || "rgb(242,245,242)",
    backgroundColor: skin.bg,
    labelColor: skin.label,
    sharingProhibited: true,
    ...start ? { relevantDate: collectAt || start } : {},
    ..._relevantDates(collectAt || start, end),
    ...end ? { expirationDate: end } : {},
    ...dead ? { voided: true } : {},
    barcodes: [{ format: "PKBarcodeFormatQR", message: code, messageEncoding: "iso-8859-1", altText: code }],
    barcode: { format: "PKBarcodeFormatQR", message: code, messageEncoding: "iso-8859-1", altText: code },
    ...atCircuit ? { locations: [{ latitude: CIRCUIT.lat, longitude: CIRCUIT.lng, relevantText: T(CIRCUIT.text) }] } : {},
    semantics: {
      eventName: rideName,
      venueName: atCircuit ? "Jeddah Corniche Circuit" : placeRaw,
      ...atCircuit ? { venueLocation: { latitude: CIRCUIT.lat, longitude: CIRCUIT.lng } } : {},
      eventType: "PKEventTypeSports",
      confirmationNumber: code,
      ...start && end ? { eventStartDate: start, eventEndDate: end } : {}
    },
    eventTicket: {
      headerFields: [
        { key: "date", label: T("DATE"), value: fmtDayShort(lang, day) || (dukan ? "Dukan" : "Petromin") },
        ...startStr ? [{ key: "time", label: T("STARTS"), value: startStr }] : []
      ],
      // The number alone over the strip (its bikes fill the right end); the lead by name, a party by its count, below it:
      // no companion's name on the front.
      primaryFields: [{ key: "booking", label: T("BOOKING NO."), value: no }],
      secondaryFields: [
        { key: "riders", label: T(count > 1 ? "RIDERS" : "RIDER"), value: count > 1 ? T("{0} riders", count) : name },
        ...collectStr ? [{ key: "collect", label: T("BIKES FROM"), value: collectStr }] : [],
        // the start is in the header: the front keeps the end
        ...endMin != null ? [{ key: "end", label: T("ENDS"), value: hm(endMin) }] : []
      ],
      auxiliaryFields: [
        ...company ? [{ key: "company", label: T("COMPANY"), value: company }] : [],
        ...count > 1 && name ? [{ key: "lead", label: T("BOOKED BY"), value: name }] : []
      ],
      backFields: [
        { key: "when", label: T("Session"), value: `${fmtDayLong(lang, day)}${hours ? " \xB7 " + hours : ""}`.trim() },
        ...collectStr ? [{ key: "collect_b", label: T("Collect your bike"), value: `${T("From {0}", collectStr)}${startStr ? ` \xB7 ${T("the ride leaves at {0}", startStr)}` : ""}` }] : [],
        { key: "venue", label: T("Venue"), value: venue },
        ...atCircuit ? [{ key: "directions", label: T("Directions"), value: DIRECTIONS, attributedValue: `<a href="${_attr(DIRECTIONS)}">${T("Open in Maps")}</a>` }] : [],
        ...company ? [{ key: "company_b", label: T("Company"), value: company }] : [],
        ...count > 1 ? [{ key: "riders_list", label: T("Riders"), value: ridersList }] : [],
        { key: "help", label: T("Good to know"), value: T(dukan ? "Show this pass on arrival. Bikes are assigned first come, first served, so arrive a little early. A helmet comes free with every bike." : "Show this pass on arrival. Bikes are assigned first come, first served, so arrive a little early to get the type you picked. A helmet comes free with every bike.") },
        { key: "ref", label: T("Reference"), value: code }
      ]
    }
  };
}
// ── A store order's pickup pass (2026-11-18, N02 of the store build "do all") ──────────────────────────────────────────
// The website's order page sends {storeOrder: {no, key, lang}} (its /api/store/wallet-pass relays it): the order's number
// and its own 32-hex key, which is the right to read the order exactly as the order's link is. No account, no token.
// store_order_pass (migration 20261119300000) answers only what the pass prints; nothing else from the body is used, and the code, the links and the serial are made here from the number and the key, not taken from the
// answer. The pass: the order number on top; the pickup day and the 20-minute handover when one was booked, else where the
// order stands; the showroom; the counter code MMO-<no>-<first six of the key>, which the staff scanner opens the order
// with; on the back the lines, the showroom's address (in Arabic when asked and kept), the order's page and its "I'm here".
// No price, no phone: a pass is shown at a counter and on a lock screen. An order that is no longer live (unpaid,
// cancelled, refunded, collected) is voided. It surfaces at the handover's start. A pass
// follows its order on its own once passes update (the end of this file); the order page's button gives a fresh one too.
// The website the links open: STORE_SITE_ORIGIN (an https origin, e.g. the staging site), else micromobility.sa.
// Only misses are metered, here (10 per address per isolate) and in the database (per visitor: this function names its
// caller's CF-Connecting-IP as x-mm-visitor-ip, which store_order_pass keys its meter on), and a right number and key
// is answered whatever either meter says (the security review of 2026-11-18, L3): the website relays every shopper's
// pass from its one address, so a lock on a few junk keys had stopped every shopper's pass.
const SO_MISS_MAX = 10, SO_MISS_WINDOW_MS = 10 * 60000;
const _soMisses = new Map();
function _soMissCount(ip, add) {
  const now = Date.now();
  let m = _soMisses.get(ip);
  if (m && now - m.at > SO_MISS_WINDOW_MS) { _soMisses.delete(ip); m = null; }
  if (add) {
    if (!m) _soMisses.set(ip, (m = { at: now, n: 0 }));
    m.n++;
    if (_soMisses.size > 1000) _soMisses.delete(_soMisses.keys().next().value);
  }
  return m ? m.n : 0;
}
const SO_STATUS = { pending: "Awaiting payment", paid: "Paid", preparing: "Preparing", ready: "Ready to collect", shipped: "Shipped",
  out: "Out for delivery", delivered: "Collected", cancelled: "Cancelled", refunded: "Refunded" };
function _soOrigin(env) {
  const o = String((env && env.STORE_SITE_ORIGIN) || "").trim().replace(/\/+$/, "");
  return /^https:\/\/[a-z0-9.-]+(:\d{2,5})?$/i.test(o) ? o : "https://micromobility.sa";
}
async function storeOrderPass(request, q, env, passTypeId, teamId) {
  const no = typeof q.no === "number" ? q.no : typeof q.no === "string" && /^\d{1,9}$/.test(q.no.trim()) ? Number(q.no.trim()) : NaN;
  const key = typeof q.key === "string" ? q.key.trim().toLowerCase() : "";
  const lang = passLang(q.lang);
  if (!Number.isInteger(no) || no < 1 || no > 999999999 || !/^[0-9a-f]{32}$/.test(key)) return json({ ok: false, error: "missing fields" }, 400);
  const SUPA = env.SUPABASE_URL || SUPA_DEFAULT;
  const ANON = env.SUPABASE_ANON_KEY;
  if (!ANON) return json({ ok: false, error: "no anon key" }, 500);
  const ip = (request.headers.get("cf-connecting-ip") || "").trim();
  const seen = ip || "?";
  const head = { apikey: ANON, ...keyAuth(ANON), "Content-Type": "application/json" };
  if (/^[0-9A-Fa-f:.]{2,45}$/.test(ip)) head["x-mm-visitor-ip"] = ip;
  let r;
  try {
    const rpc = await fetch(`${SUPA}/rest/v1/rpc/store_order_pass`, { method: "POST", headers: head, body: JSON.stringify({ p_no: no, p_track: key }) });
    if (!rpc.ok) return json({ ok: false, error: "lookup failed" }, 502);
    r = await rpc.json();
  } catch (e) {
    return json({ ok: false, error: "lookup failed" }, 502);
  }
  if (r && r.ok === false && r.error === "not_pickup") return json({ ok: false, error: "not_pickup" }, 409);
  const p = r && r.ok === true && r.pass && typeof r.pass === "object" ? r.pass : null;
  if (!p || Number(p.no) !== no) {
    // a miss: the database's lock for this visitor, or this address's misses here, said as a lock, never as a missing order
    const n = _soMissCount(seen, true);
    if ((r && r.ok === false && r.error === "throttled") || n > SO_MISS_MAX) return json({ ok: false, error: "throttled" }, 429);
    return json({ ok: false, error: "not_found" }, 404);
  }
  try {
    const live = await _issue(request, env, { p_kind: "store", p_serial: `store-${no}`, p_ref: { no: String(no), key }, p_lang: lang }, head);
    const pkpass = await buildStorePkpass(p, { live, no, key, lang, origin: _soOrigin(env), signer: await getSigner(env), passTypeId, teamId });
    return new Response(pkpass, {
      headers: {
        "Content-Type": "application/vnd.apple.pkpass",
        "Content-Disposition": `attachment; filename="order-MM-${no}.pkpass"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (e) {
    console.error("wallet-pass: sign failed", (e && e.stack) || e);
    return json({ ok: false, error: "sign failed" }, 500);
  }
}
async function buildStorePkpass(p, cfg) {
  const { pass, files } = lprojFiles((lang) => _storePass(p, cfg, lang), passLang(cfg.lang));
  return _seal(pass, { "icon.png": PASS_IMAGES["icon.png"], "icon@2x.png": PASS_IMAGES["icon@2x.png"], "icon@3x.png": PASS_IMAGES["icon@3x.png"],
    "logo.png": PASS_IMAGES["logo.png"], "logo@2x.png": PASS_IMAGES["logo@2x.png"], "logo@3x.png": PASS_IMAGES["logo@3x.png"], ...files }, cfg.signer, cfg.live);
}
function _storePass(p, cfg, lang) {
  const T = (s, ...a) => tr(lang, s, ...a);
  const hm = (min) => fmtTime(lang, min);
  const no = cfg.no, key = cfg.key;
  const code = `MMO-${no}-${key.slice(0, 6)}`;
  const page = `${cfg.origin}/store/order/${no}?k=${key}`;
  const status = SO_STATUS[String(p.status || "")] || "";
  const live = p.live === true;
  const ready = p.ready === true;
  // the handover booked (store_orders.handover {day, at, to}): a Riyadh day and two clock times, else none
  const s = p.slot && typeof p.slot === "object" ? p.slot : null;
  const day = s && /^\d{4}-\d{2}-\d{2}$/.test(String(s.day || "")) ? String(s.day) : "";
  const fromMin = day ? _pmMin(s.from) : null, toMin = day ? _pmMin(s.to) : null;
  const hours = fromMin != null ? `${hm(fromMin)}${toMin != null ? ` - ${hm(toMin)}` : ""}` : "";
  const startAt = fromMin != null ? `${day}T${String(s.from).padStart(5, "0")}:00+03:00` : "";
  // a window running past midnight (21:40 - 00:00) ends on the next day
  let endAt = "";
  if (startAt && toMin != null) {
    const end = new Date(Date.parse(startAt) + (((toMin - fromMin) + 1440) % 1440 || 1440) * 60000);
    const r = new Date(end.getTime() + 3 * 3600000).toISOString();
    endAt = `${r.slice(0, 19)}+03:00`;
  }
  // The pass leaves the stack on its own once the pickup day is over (2026-12-09): the end of that day in Riyadh, or the
  // handover's end when it runs past midnight. An order with no day booked yet keeps no expiry.
  const expires = day ? (endAt && endAt.slice(0, 10) > day ? endAt : `${day}T23:59:00+03:00`) : "";
  const items = Array.isArray(p.items) ? p.items.filter((x) => x && typeof x === "object").slice(0, 6) : [];
  const lines = items.map((x) => {
    const qty = Number.isInteger(x.qty) && x.qty > 0 && x.qty <= 10 ? x.qty : 1;
    const variant = _pmText(x.variant, 40);
    return `${_pmText(x.name, 80)}${variant ? ` \xB7 ${variant}` : ""} \xD7 ${qty}`;
  }).filter((x) => x.trim()).join("\n");
  const sr = p.showroom && typeof p.showroom === "object" ? p.showroom : {};
  const showEn = _pmText(sr.en, 120), showAr = _pmText(sr.ar, 120);
  const showBack = (passLang(cfg.lang) === "ar" && showAr) || showEn || showAr; // the address in the language the order page asked for, in every lproj
  const name = _pmText(p.name, 40);
  const primaryValue = day ? fmtDayShort(lang, day) : T(ready ? "Ready" : "Preparing");
  return {
    formatVersion: 1,
    passTypeIdentifier: cfg.passTypeId,
    teamIdentifier: cfg.teamId,
    serialNumber: `store-${no}`,
    organizationName: "MicroMobility",
    description: T("Order MM-{0} - pickup", no),
    foregroundColor: EXP.fg,
    backgroundColor: EXP.bg,
    labelColor: EXP.label,
    sharingProhibited: true,
    ...live ? {} : { voided: true },
    ...startAt ? { relevantDate: startAt } : {},
    ...expires ? { expirationDate: expires } : {},
    ..._relevantDates(startAt, endAt),
    barcodes: [{ format: "PKBarcodeFormatQR", message: code, messageEncoding: "iso-8859-1", altText: `MM-${no}` }],
    barcode: { format: "PKBarcodeFormatQR", message: code, messageEncoding: "iso-8859-1", altText: `MM-${no}` },
    generic: {
      headerFields: [{ key: "order", label: T("ORDER"), value: `MM-${no}` }],
      primaryFields: [{ key: "pickup", label: T("PICKUP"), value: primaryValue }],
      secondaryFields: [
        ...hours ? [{ key: "time", label: T("TIME"), value: hours }] : [],
        ...status ? [{ key: "status", label: T("STATUS"), value: T(status) }] : []
      ],
      auxiliaryFields: [
        { key: "showroom", label: T("SHOWROOM"), value: showEn || T("Jeddah") },
        ...name ? [{ key: "name", label: T("NAME"), value: name }] : []
      ],
      backFields: [
        ...day ? [{ key: "when", label: T("Pickup"), value: `${fmtDayLong(lang, day)}${hours ? " \xB7 " + hours : ""}`.trim() }] : [],
        ...lines ? [{ key: "items", label: T("In this order"), value: lines }] : [],
        ...showBack ? [{ key: "showroom_b", label: T("Showroom"), value: showBack }] : [],
        { key: "page", label: T("Your order"), value: page, attributedValue: `<a href="${_attr(page)}">${T("Open your order")}</a>` },
        ...live ? [{ key: "here", label: T("At the showroom"), value: `${page}#arrive`, attributedValue: `<a href="${_attr(page + "#arrive")}">${T("I'm here")}</a>` }] : [],
        { key: "help", label: T("Good to know"), value: T("Show this pass at the counter when you collect your order.") },
        { key: "ref", label: T("Reference"), value: code }
      ]
    }
  };
}
function _numsDisplay(nums) {
  if (!nums || !nums.length) return "";
  if (nums.length === 1) return `#${nums[0]}`;
  const consecutive = nums.every((n, i2) => i2 === 0 || n === nums[i2 - 1] + 1);
  if (consecutive) return `#${nums[0]}-#${nums[nums.length - 1]}`;
  return nums.map((n) => `#${n}`).join(", ");
}
function _shortWhen(day, date) {
  const d = String(day || "").trim().slice(0, 3);
  // queue_entries stores ISO dates ("2026-10-31"), which the year strip below never touched: the header read
  // "Sat 2026-10-31". It reads "Sat 31 Oct", from the parts alone, no Intl (bug hunt 2026-10-28).
  const iso = String(date || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dt = iso && MON[+iso[2] - 1] ? `${+iso[3]} ${MON[+iso[2] - 1]}` : String(date || "").trim().replace(/\s*\d{4}\s*$/, "");
  return `${d} ${dt}`.trim();
}
const _MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function _meetUrl(sess) {
  const u = sess && sess.meet_url ? String(sess.meet_url) : "";
  return /^https:\/\//.test(u) ? u : DIRECTIONS;
}
// When a ride's breakfast spot is told, in Riyadh time ("Fri 9 Oct, 8:00 pm"), while that is still ahead;
// "" when it is told already or the ride holds nothing back.
function _revealAhead(sess) {
  const r = Date.parse((sess && sess.reveal_at) || "");
  if (!(r > Date.now())) return "";
  try {
    return new Date(r).toLocaleString("en-GB", { timeZone: "Asia/Riyadh", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
  } catch (e) { return "soon"; }
}
const CIRCUIT = { lat: 21.6266, lng: 39.1099, text: "Your ride is nearby - the Circuit is just ahead" };
// A session with no bike is not "your ride" (the owner, 2026-10-18).
const CIRCUIT_ANY = { ...CIRCUIT, text: "The Circuit is just ahead" };
// Where the ride meets, as coordinates. No link of its own means the circuit (the directions
// link is the circuit's too). A link of its own is placed only when it spells out coordinates
// (".../@21.5,39.1,17z", "?q=21.5,39.1", "?query=..." and the like); a short maps.app.goo.gl
// link does not, and then there is no place rather than the wrong one.
// A session staff placed elsewhere (sessions.location other than the circuit: an event at the Yacht Club, Run
// for Her, a workshop at a branch) with no link of its own has no place either: its pin was the circuit's, with
// "The Circuit is just ahead", while the pass named its own venue (bug hunt 2026-10-28).
function _meetPlace(sess, bikeRide = true, away = false) {
  const u = _meetUrl(sess);
  if (u === DIRECTIONS) return away ? null : bikeRide ? CIRCUIT : CIRCUIT_ANY;
  let s = u;
  try { s = decodeURIComponent(u); } catch (e) { /* keep the raw link */ }
  const m = s.match(/@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/) || s.match(/[?&](?:q|query|ll|destination|daddr)=(?:loc:)?(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const lat = +m[1], lng = +m[2];
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return null;
  return { lat, lng, text: bikeRide ? "Your ride's meeting point is nearby" : "Your meeting point is nearby" };
}
// The point staff set on the map for where the session meets (sessions.meet_lat / meet_lng, both or neither, 2026-11-13),
// with its name (meet_name) as the Lock Screen text; null when it has none, and the link is read as before.
function _meetCoords(sess, bikeRide = true) {
  if (!sess || sess.meet_lat == null || sess.meet_lng == null || sess.meet_lat === "" || sess.meet_lng === "") return null;
  const lat = Number(sess.meet_lat), lng = Number(sess.meet_lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  const name = String(sess.meet_name || "").replace(/\s+/g, " ").trim().slice(0, 80);
  return { lat, lng, text: name || (bikeRide ? "Your ride's meeting point is nearby" : "Your meeting point is nearby") };
}
// relevantDates (iOS 18): one window, written with its offset ("2026-09-23T20:15:00+03:00"), only when it runs forward.
function _relevantDates(from, to) {
  const a = Date.parse(from || ""), b = Date.parse(to || "");
  return Number.isFinite(a) && Number.isFinite(b) && b > a ? { relevantDates: [{ startDate: from, endDate: to }] } : {};
}
function _attr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
// The app's own tests (_isCommunity, _isApprovalRide, _commPublished), read off the same row.
function _isCommunity(s) {
  return !!s && s.event_kind === "community" && s.ride_kind !== "snd96";
}
function _isApprovalRide(s) {
  return _isCommunity(s) && s.needs_approval !== false;
}
function _commPublished(s) {
  return _isCommunity(s) && s.hide_queue === false;
}
function _sessionDates(b, clock) {
  try {
    // queue_entries stores the date as plain ISO, so that is the form to read first. The
    // long form ("23 Sep 2026") is still accepted for anything that hands one over. Matching
    // only the long form meant no date ever parsed: every pass was built without a
    // relevantDate and without an expirationDate, so none of them surfaced on the lock screen
    // when the ride came round, and none of them ever went stale.
    const _raw = String(b.session_date || "");
    const _iso = _raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    const md = _iso ? null : _raw.match(/(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})/);
    if (!_iso && !md) return null;
    const mo = _iso ? +_iso[2] : _MONTHS[md[2].slice(0, 3).toLowerCase()];
    if (!mo) return null;
    const day = _iso ? +_iso[3] : +md[1], year = _iso ? +_iso[1] : +md[3];
    const p2 = (n) => String(n).padStart(2, "0");
    // Minutes from the start of the session's own day, as a Jeddah timestamp. Counting past 24:00
    // rolls into the next day, so a ride that ends at or after midnight ends the day after.
    const at = (min) => {
      const t = new Date(Date.UTC(year, mo - 1, day) + min * 6e4);
      return `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}T${p2(t.getUTCHours())}:${p2(t.getUTCMinutes())}:00+03:00`;
    };
    const endOfDay = (min) => Math.floor(min / 1440) * 1440 + 23 * 60 + 59;
    const parseT = (s) => {
      const t = s.match(/(\d{1,2})(?::(\d{2}))?\s*([AaPp])/);
      let h = +t[1];
      const min = t[2] ? +t[2] : 0;
      const pm = /p/i.test(t[3]);
      if (pm && h !== 12) h += 12;
      if (!pm && h === 12) h = 0;
      return h * 60 + min;
    };
    if (clock) {
      return {
        collect: clock.collectMin != null ? at(clock.collectMin) : null,
        start: at(clock.startMin),
        // A ride with no end on its clock (the ones staff approve) runs out at the end of its day.
        end: at(clock.endMin != null ? clock.endMin : endOfDay(clock.startMin))
      };
    }
    const times = String(b.session_time || "").match(/\d{1,2}(?::\d{2})?\s*[AaPp][Mm]/g) || [];
    const startMin = times.length ? parseT(times[0]) : 0;
    let endMin = times.length >= 2 ? parseT(times[times.length - 1]) : endOfDay(startMin);
    if (times.length >= 2 && endMin <= startMin) endMin += 1440; // "9:00 PM - 12:30 AM"
    return { collect: null, start: at(startMin), end: at(endMin) };
  } catch (e) {
    return null;
  }
}
// The rider's lockers that night (customer_lockers, token-checked, 2026-11-09): on these bookings, or the rider's own
// with no booking that evening. Read here like the add-ons, never taken from the device; none read, none printed.
// a locker's hours, in minutes after midnight, read on the rider's own clock
const LOCKER_SPANS = { early: [1080, 1200], late: [1260, 1380], both: [1080, 1380], pm: [1140, 1260] };
const _lockerLine = (l, lang = "en") => {
  const s = LOCKER_SPANS[l.period];
  return [l.code ? tr(lang, "Locker {0}", l.code) : tr(lang, "Locker"), s ? `${fmtTime(lang, s[0])} - ${fmtTime(lang, s[1])}` : ""].filter(Boolean).join(" · ");
};
async function _serverLockers(SUPA, hdr, customerId, token, group, day) {
  try {
    const r = await fetch(`${SUPA}/rest/v1/rpc/customer_lockers`, { method: "POST", headers: hdr, body: JSON.stringify({ p_id: customerId, p_token: token }) });
    if (!r.ok) return [];
    const rows = await r.json();
    if (!Array.isArray(rows)) return [];
    const ids = new Set(group.map((x) => x.id));
    return rows.filter((x) => x && (x.status === "reserved" || x.status === "in_use") && ((x.booking_id && ids.has(x.booking_id)) || (!x.booking_id && day && String(x.day) === day)))
      .slice(0, 6).map((x) => ({ code: x.code ? String(x.code).replace(/[^A-Za-z0-9]/g, "").slice(0, 8) : "", period: String(x.period || "") }));
  } catch {
    return [];
  }
}
// A booking's add-ons as queue_entries.addons stores them: a JSON list of item ids or {id, qty, p}.
// p is the unit price the line was sold at (the database stamps it, 20261004120000); it is kept, and a line is
// merged only with one of the same id at the same price, as the app's entryAddons does.
function _entryAddons(raw) {
  let list;
  try { list = Array.isArray(raw) ? raw : raw ? JSON.parse(raw) : []; } catch (e) { return null; }
  if (!Array.isArray(list)) return null;
  const out = [];
  for (const a of list) {
    const id = a && typeof a === "object" ? a.id : a;
    const qty = a && typeof a === "object" ? Math.max(1, Number(a.qty) || 1) : 1;
    const p = a && typeof a === "object" && typeof a.p === "number" && Number.isFinite(a.p) ? a.p : undefined;
    if (id == null || id === "") continue;
    const ex = out.find((x) => x.id === String(id) && x.p === p);
    if (ex) ex.qty += qty;
    else out.push(p === undefined ? { id: String(id), qty } : { id: String(id), qty, p });
  }
  return out;
}
// The paid locker fee rides on the booking as an add-on line {id: 'locker', qty: 1, p: fee} with no inventory row.
const LOCKER_LINE = "locker";
// The party's add-ons: {addons: [{n, q, p}], known}. Each line is priced as the desk and the wallet charge it
// (_wallet_amount: the line's own p, else today's inventory price), and named from the inventory (readable with
// the anon key, as the app reads it). known is false when a line's price could not be read.
async function _serverAddons(SUPA, ANON, group) {
  const want = new Map();
  for (const r of group) {
    const list = _entryAddons(r.addons);
    if (!list) return { addons: [], known: false };
    for (const a of list) {
      const key = a.id + "|" + (a.p === undefined ? "" : a.p);
      const w = want.get(key);
      if (w) w.q += a.qty;
      else want.set(key, { id: a.id, q: a.qty, p: a.p });
    }
  }
  if (!want.size) return { addons: [], known: true };
  try {
    const need = [...new Set([...want.values()].map((w) => w.id).filter((id) => id !== LOCKER_LINE))];
    let by = new Map();
    if (need.length) {
      const ids = need.slice(0, 50).map((i) => `"${i.replace(/["\\]/g, "")}"`).join(",");
      const res = await fetch(`${SUPA}/rest/v1/inventory?select=id,name,price&id=in.(${encodeURIComponent(ids)})`, {
        headers: { apikey: ANON, ...keyAuth(ANON) }
      });
      if (!res.ok) return { addons: [], known: false };
      const rows = await res.json();
      by = new Map((Array.isArray(rows) ? rows : []).map((x) => [String(x.id), x]));
    }
    const out = [];
    for (const { id, q, p } of want.values()) {
      const it = by.get(id);
      let price;
      if (p !== undefined) price = p;
      else if (it) price = it.price != null && !Number.isNaN(+it.price) ? +it.price : 0;
      else return { addons: [], known: false };
      const n = (it && it.name) || (id === LOCKER_LINE ? "Locker" : "Add-on");
      out.push({ n, q, p: Math.round(price * q * 100) / 100 });
    }
    return { addons: _cleanAddons(out), known: true };
  } catch (e) {
    return { addons: [], known: false };
  }
}
function _cleanAddons(a) {
  if (!Array.isArray(a)) return [];
  return a.slice(0, 20).map((x2) => ({
    n: String(x2 && x2.n || "").replace(/\s+/g, " ").trim().slice(0, 60),
    q: Math.max(1, Math.min(99, parseInt(x2 && x2.q, 10) || 1)),
    p: Math.max(0, Math.min(1e5, Math.round((Number(x2 && x2.p) || 0) * 100) / 100))
  })).filter((x2) => x2.n);
}
// What the rider needs to know about when: the moment bikes start going out, and the moment
// the ride leaves. A ride staff approve stores its clock as "gathering - start", so both
// numbers are already there and both are read straight off it. Every other ride stores
// "start - end": the ride leaves at the first, and bikes go out 45 minutes before it, which
// is a quarter past eight for the nine o'clock circuit sessions.
const COLLECT_BEFORE_MIN = 45;
function _sessTimes(sess) {
  const raw = _sessClock(sess);
  const parts = String(raw).split("-").map((x) => x.trim()).filter(Boolean);
  if (parts.length < 1) return null;
  const approval = _gathersTime(sess);
  const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  let startMin = toMin(approval ? parts[1] || parts[0] : parts[0]);
  if (startMin == null) return null;
  // Staff set the collection time on the session itself. A ride they approve keeps its
  // gathering time as that moment; anything with no time set falls back to three quarters
  // of an hour before the ride leaves.
  // A ride with no bike to hand out and no gathering (the pool, T100, an event) has no such moment at
  // all: the app's ticket shows none (_needsBike), and the pass printed BIKE COLLECTION 45 minutes before a
  // swim.
  const set = toMin(_sessSlot(sess, "_collect"));
  const collectMin = approval ? (parts[1] ? toMin(parts[0]) : null) : // one time alone is not a gathering and a start: it stood on the pass as both
     !_needsBike(_rideOf(sess)) ? null : (set != null ? set : Math.max(0, startMin - COLLECT_BEFORE_MIN));
  // Gathering before midnight for a ride that leaves after it: the ride leaves the next day.
  if (approval && collectMin != null && startMin < collectMin) startMin += 1440;
  let endMin = approval ? null : toMin(parts[1] || "");
  // A ride that runs past midnight ("21:00 - 00:30") ends the next day. Read as the same day,
  // its end fell before its start, and the pass expired on the morning of the ride.
  if (endMin != null && endMin <= startMin) endMin += 1440;
  return { collectMin, startMin, endMin };
}
function _sessSlot(sess, key) {
  try {
    const slots = sess && sess.bike_slots ? JSON.parse(sess.bike_slots) : null;
    return (slots && slots[key]) || "";
  } catch (e) { return ""; }
}
function _sessClock(sess) {
  try {
    const slots = sess && sess.bike_slots ? JSON.parse(sess.bike_slots) : null;
    return (slots && slots._time) || "";
  } catch (e) { return ""; }
}
// Does this ride's _time read as "gather, then set off", or as a plain "starts - ends"?
// It used to be inferred from community + needs_approval, which is true of the pool session
// and the T100 prep as well - and those do NOT gather. Their _time is an ordinary start-end
// window, so the pass printed the session's END as the moment the ride leaves, and dropped
// the end time entirely, leaving the pass live for hours after the session was over.
// The app keys this off KIND_TRAITS.gathering; this is the same table.
// The Victory Lap gathers (doors open, then the first heat); the DEFE run does not.
// The KAUST Triathlon's races (the app's KTRI_RACES): name and start.
const KTRI_RACES = { oly: ["Olympic", "06:30"], spr: ["Sprint", "07:30"], oly_team: ["Olympic relay team", "06:30"], spr_team: ["Sprint relay team", "07:30"], champs: ["Future Champs run", "09:00"] };
// The Victory Lap's races and divisions (the app's vlRace_ and vlDiv_ words).
const VL_RACES = { ws: "Women’s Singles", ms: "Men’s Singles", wd: "Women’s Doubles", md: "Men’s Doubles", xd: "Mixed Doubles" };
const VL_DIVS = { so: "Sprint Open", se: "Sprint Elite", op: "Open", el: "Elite" };
// The second edition (2 January 2027) calls its short race Sprint (the app's _vlDivTxt).
const _vlDivName = (d, s) => d === "so" && (Number(s && s.vl && s.vl.ed) === 2 || String(s && s.id || "") === "2027-01-02-vl") ? "Sprint" : VL_DIVS[d];
const KTRI_REG_URL = "https://rec.coastline-fm.com/events/kaust-triathlon-2026/register";
const GATHERS = { saturday: true, snd96: true, runher: true, vlap: true, petromin: false, swim: false, workshop: false, jcc: false, defe5k: false, yoga: false, farm: true, ktri: false, testride: false, paint: false, wed: true, fri: true };
// The kinds that hand out no bike (the app's KIND_TRAITS bike:false).
const NO_BIKE = { swim: true, workshop: true, event: true, runher: true, vlap: true, defe5k: true, blood: true, yoga: true, farm: true, ktri: true, paint: true, fri: true };
// The kinds the app offers no pass for (its _walletOk), refused by onRequestPost.
const NO_PASS = { t100r: true, ktbus: true, arena: true, rm10k: true };
// A ride: a bike is handed out, or the riders bring their own (the Friday Ride).
function _isRide(ride) {
  return _needsBike(ride) || ride === "fri";
}
// Who a booking is for, by kind: riders only on a ride.
function _people(ride) {
  if (ride === "runher" || ride === "defe5k") return { one: "Runner", many: "Runners" };
  if (ride === "vlap") return { one: "Athlete", many: "Athletes" };
  return _isRide(ride) ? { one: "Rider", many: "Riders" } : { one: "Participant", many: "Participants" };
}
// What the booking is for, where a ride staff approve shows no number.
function _whatLabel(ride) {
  if (_isRide(ride)) return "RIDE";
  if (ride === "runher" || ride === "defe5k") return "RUN";
  if (ride === "vlap") return "RACE";
  return ride === "event" ? "EVENT" : "SESSION";
}
function _needsBike(ride) {
  return !NO_BIKE[ride];
}
function _gathersTime(sess) {
  // Needing staff approval is NOT what makes a ride gather: the National Day ride gathers
  // and is open to all. The ride kind decides, exactly as KIND_TRAITS does in the app — and
  // the kind alone, because the National Day ride is no longer under the community umbrella.
  return !!sess && GATHERS[_rideOf(sess)] === true;
}
// Each ride is told apart in a crowded Wallet by its own colour, and named by its own words.
// Each pass in its event-picker card's colours (the owner, 2026-10-06: "make sure that the apple pass booking cards
// are themed the same way the event picker card is themed"), with its card's art (pass-images.js RIDE_IMAGES):
// fg the text, label the field labels. MicroMobility Experiences' rides (the Saturday ride, the pool, T100) are
// white with ink and the brand's green (its labels darkened to read on white, 5.4:1); Run for Her white with its
// navy ink and pink (4.9:1); an event white with the violet (7:1); the circuit its navy. Petromin keeps the
// company's own red and National Day its green, as before.
const EXP = { bg: "rgb(255,255,255)", fg: "rgb(26,25,25)", label: "rgb(7,122,75)" };
// The colours of the owner's second round of themes (2026-12-30) are each drawing's own top colour, ink and second colour.
const RIDES = {
  saturday: { bg: "rgb(11,61,44)", fg: "rgb(255,255,255)", label: "rgb(143,227,184)", venue: "Saturday Social Ride" },
  // A community member's Saturday pass (2026-11-29): a deep brand green with white type (7.9:1) and pale mint labels (6.3:1)
  saturday_member: { bg: "rgb(4,92,56)", fg: "rgb(255,255,255)", label: "rgb(190,245,215)", venue: "Saturday Social Ride" },
  // The Wednesday Community Ride (2026-11-25): the Saturday ride's look, its own name
  // its own night blue, white type and the windows' amber on the labels (the owner's picks, 2026-12-10; 9.9:1 on the blue)
  wed:      { bg: "rgb(47,77,104)", fg: "rgb(255,255,255)", label: "rgb(255,226,163)", venue: "Wednesday Community Ride" },
  // The Friday Ride (2026-12-06): the Wednesday ride's shape for now, its own name
  // its tag's coral, white type (5.2:1) and a pale peach on the labels (4.6:1) (the owner's picks, 2026-12-10)
  fri:      { bg: "rgb(154,52,18)", fg: "rgb(255,255,255)", label: "rgb(255,224,204)", venue: "Friday Ride" },
  // A test ride of shop bikes (2026-11-18): its ticket band's coral (styles.css .ev-testride), as the Friday Ride's look;
  // it was drawn as the Saturday Social Ride (full review 2026-12-22)
  testride: { bg: "rgb(63,63,70)", fg: "rgb(255,255,255)", label: "rgb(253,186,116)", venue: "Test ride" },
  // The Triathlon Youth Session (2026-12-14): its tag's Saudi green, white type and pale mint labels
  tyouth:   { bg: "rgb(0,90,44)", fg: "rgb(255,255,255)", label: "rgb(255,211,77)", venue: "Triathlon Youth Session" },
  // The one ride that does not take the near-black field the others use: a dark maroon read
  // as muddy brown rather than as a colour, and the salmon labels on it looked washed out.
  // Petromin commits to its red instead - the same rgb(163,59,46) the app tints this ride
  // with everywhere else - with a pale warm tint for the labels. Both clear AA against the
  // near-white foreground (5.9:1) and the field (4.9:1); do not darken the label towards
  // salmon again, it drops to 2.7:1.
  petromin: { bg: "rgb(163,59,46)", label: "rgb(255,214,203)", venue: "Petromin Wednesday Ride" },
  // Dukan's employees on the same nights (2026-11-12, micromobility.sa/dukan): Dukan's own green (#1b7563, dukan.me), labels
  // in its pale mint (4.9:1 on the green), the near-white text (5.1:1): both clear AA. Never named after Petromin: the night is theirs too.
  dukan:    { bg: "rgb(27,117,99)", label: "rgb(214,247,238)", venue: "Dukan Ride Night" },
  // the pool: the kind's own accent on the labels (styles.css --k-pool, 2026-11-13; 4.8:1 on white), as its row and ticket
  // pool blue with white type (4.9:1) and the palest water on the labels (4.6:1), the lane ropes on its strip (2026-12-10)
  swim:     { bg: "rgb(13,125,143)", fg: "rgb(255,255,255)", label: "rgb(236,251,253)", venue: "Triathlon Pool Session" },
  // teal with white type and mint labels (6.3:1) (2026-12-10; coral is the Friday Ride's)
  workshop: { bg: "rgb(15,63,60)", fg: "rgb(255,255,255)", label: "rgb(251,191,36)", venue: "T100 Triathlon Prep" },
  // Saudi National Day 96 - the guideline's deep green field, with the lime tint on labels.
  snd96:    { bg: "rgb(0,38,40)",  label: "rgb(140,220,70)", venue: "Jeddah Corniche Circuit" },
  runher:   { bg: "rgb(255,255,255)", fg: "rgb(20,48,77)", label: "rgb(194,65,110)", venue: "Run for Her" },
  event:    { bg: "rgb(248,243,255)", fg: "rgb(46,16,101)", label: "rgb(100,37,203)", venue: "MicroMobility Event" },
  // the tickets' own inks (styles.css th-vlap, th-defe5k)
  vlap:     { bg: "rgb(255,255,255)", fg: "rgb(13,13,13)", label: "rgb(91,63,214)", venue: "Victory Lap" },
  defe5k:   { bg: "rgb(253,240,246)", fg: "rgb(74,18,48)", label: "rgb(138,32,82)", venue: "DEFE 5KM Run" },
  // The Blood Donation event: a donor's pass the campaign's deep green with its neon, a visitor's white with the same ink
  // (the owner, 2026-11-05: "in apple pass card make sure to differentiate too"; picked "black stripe, white pass"), so
  // the two differ even collapsed in the stack. Neon clears 13:1 on the green; the label green 6.4:1 on white.
  blood:    { bg: "rgb(160,15,51)", fg: "rgb(255,255,255)", label: "rgb(255,225,230)", venue: "MicroMobility Blood Donation" },
  blood_visitor: { bg: "rgb(255,245,246)", fg: "rgb(76,5,25)", label: "rgb(160,15,51)", venue: "MicroMobility Blood Donation" },
  // The circuit's own card colours: the navy field it is drawn on, white type, and the pale cyan its
  // meta line uses. Both clear AA.
  // Yoga (2026-11-12, styles.css th-yoga): cream with the deep earth ink and clay labels (4.8:1 on the cream)
  yoga:     { bg: "rgb(243,233,246)", fg: "rgb(64,32,79)", label: "rgb(109,52,133)", venue: "Hatha Yoga for Cyclists" }, // lilac with plum since 2026-12-10 (6.5:1)
  // The Farm House Night (2026-11-13, styles.css th-farm): the venue's cream with its deep ink and rust labels (6.8:1 on the cream)
  farm:     { bg: "rgb(28,20,16)", fg: "rgb(255,255,255)", label: "rgb(255,210,122)", venue: "Farm House Night" }, // the night with its string lights since 2026-12-10 (12:1)
  // The KAUST Triathlon (2026-11-22, styles.css th-ktri, "Red Sea Dawn"): white with the navy ink and KAUST blue labels (6.2:1)
  ktri:     { bg: "rgb(232,244,255)", fg: "rgb(11,47,87)", label: "rgb(15,76,138)", venue: "KAUST Triathlon" },
  // The Tee Painting Workshop (2026-11-23, styles.css th-paint, "Paint Splash"): canvas white with the navy ink and the paint's red labels (5.6:1)
  paint:    { bg: "rgb(255,253,247)", fg: "rgb(31,42,68)", label: "rgb(199,54,43)", venue: "Tee Painting Workshop" },
  jcc:      { bg: "rgb(6,52,111)", fg: "rgb(255,255,255)", label: "rgb(159,213,238)", venue: "Open Sports Day" } // the night's name; the circuit is its Venue field (VENUES)
};
function _rideOf(sess) {
  if (!sess) return "jcc";
  // The National Day ride is a circuit night that is still itself: it left the umbrella, so
  // asking the umbrella first answered "jcc" and the pass came out in the circuit's black,
  // printed the gathering time as RIDE STARTS and invented a bike collection 45 minutes
  // before it. Its kind is read first, exactly as _rideKind does in the app.
  if (sess.ride_kind === "snd96") return "snd96";
  if (sess.event_kind !== "community") return "jcc";
  const k = sess.ride_kind;
  return k === "petromin" || k === "swim" || k === "workshop" || k === "runher" || k === "event" || k === "vlap" || k === "defe5k" || k === "blood" || k === "yoga" || k === "farm" || k === "ktri" || k === "paint" || k === "wed" || k === "fri" || k === "tyouth" || k === "testride" ? k : "saturday";
}
function _bikeLabel(t) {
  const k = String(t || "").trim().toLowerCase().replace(/[\s_-]+/g, "");
  const map = {
    road: "Road",
    hybrid: "Hybrid",
    mountain: "Mountain",
    gravel: "Gravel",
    any: "Any",
    roadcarbon: "Road Carbon"
  };
  if (map[k]) return map[k];
  const s = String(t || "").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}
// Apple's WWDR intermediate (G4), the second certificate in every pass signature: shipped in the bundle (wwdr-g4.js),
// so no pass waits on, or fails with, a download from apple.com (full review 2026-12-22).
let _wwdr = null;
async function getWWDR() {
  if (!_wwdr) _wwdr = b64Bytes(WWDR_G4_B64);
  return _wwdr;
}
const configured = (env) => !!((env.APPLE_PASS_CERT_PEM && env.APPLE_PASS_KEY_PEM) || env.APPLE_PASS_P12_BASE64);
// The signing key and certificate, opened once per isolate for a given set of credentials (a
// failure is not kept, so a corrected secret takes effect on the next request).
const _signers = new Map();
function getSigner(env) {
  const key = env.APPLE_PASS_CERT_PEM && env.APPLE_PASS_KEY_PEM
    ? `pem:${env.APPLE_PASS_CERT_PEM}\n${env.APPLE_PASS_KEY_PEM}\n${env.APPLE_PASS_KEY_PASSWORD || ""}`
    : `p12:${env.APPLE_PASS_P12_BASE64}\n${env.APPLE_PASS_P12_PASSWORD || ""}`;
  let p = _signers.get(key);
  if (!p) { p = loadSigner(env).catch((e) => { _signers.delete(key); throw e; }); _signers.set(key, p); }
  return p;
}
async function loadSigner(env) {
  if (env.APPLE_PASS_CERT_PEM && env.APPLE_PASS_KEY_PEM) {
    const s = await importSigner(certPemToDer(env.APPLE_PASS_CERT_PEM), await keyPemToPkcs8(env.APPLE_PASS_KEY_PEM, env.APPLE_PASS_KEY_PASSWORD || ""));
    s.source = "pem";
    return s;
  }
  const p12 = await openP12(b64ToBytes(env.APPLE_PASS_P12_BASE64), env.APPLE_PASS_P12_PASSWORD || "");
  const s = await importSigner(p12.cert, p12.keyPkcs8);
  s.source = "p12 (" + p12.how + ")";
  return s;
}
// GET ?selftest: a signature over a fixed manifest, answered as { ok } alone (2026-10-05: the answer
// is public; the certificate that made it is logged instead). At most SELFTEST_PER_MIN a minute per
// isolate: each is an RSA signature, and on a cold start a Keychain .p12 that takes a second to open.
const SELFTEST_MANIFEST = '{"pass.json":"da39a3ee5e6b4b0d3255bfef95601890afd80709"}';
const SELFTEST_PER_MIN = 6;
let _stWindow = 0, _stSpent = 0;
export async function onRequestGet(context) {
  const { request, env } = context;
  if (!new URL(request.url).searchParams.has("selftest")) return json({ ok: false, error: "POST a booking" }, 405);
  if (!configured(env) || !env.APPLE_PASS_TYPE_ID || !env.APPLE_TEAM_ID) return json({ ok: false, skipped: "wallet not configured" }, 501);
  const now = Date.now();
  if (now - _stWindow >= 60000) { _stWindow = now; _stSpent = 0; }
  if (++_stSpent > SELFTEST_PER_MIN) return json({ ok: false, error: "rate limited" }, 429);
  try {
    const signer = await getSigner(env);
    const wwdr = await getWWDR();
    const signature = await signDetached(signer, strBytes(SELFTEST_MANIFEST), [wwdr]);
    if (!signature || !signature.length) throw new Error("empty signature");
    console.log("wallet-pass: selftest signed", JSON.stringify({ source: signer.source, subject: signer.info.subject, issuer: signer.info.issuerName, notAfter: signer.info.notAfter }));
    return json({ ok: true });
  } catch (e) {
    console.error("wallet-pass: selftest failed", (e && e.stack) || e);
    return json({ ok: false, error: "sign failed" }, 500);
  }
}
function strBytes(s) {
  return new TextEncoder().encode(s);
}
function b64Bytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i2 = 0; i2 < bin.length; i2++) out[i2] = bin.charCodeAt(i2);
  return out;
}
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
}

// ── Passes that update themselves, and the member card (2026-12-25, migration 20261228130000) ────────────────────────────
// The database keeps a list of the passes made (wpass), each with a secret of its own. A pass that is on it carries
// webServiceURL and authenticationToken: the phone that adds it registers here (/api/passes/v1/...,
// functions/api/passes/[[path]].js), and after an empty push from Apple it asks for the pass again. The pass is then
// drawn from what the database says now, by the same builders. Before the migration is applied, or with PASS_UPDATES
// set to "off", a pass is made exactly as before: without those two fields, never updated.
//
// Who may read what: every call Apple's protocol signs (register, unregister, the pass) carries "ApplePass <secret>",
// and the database compares serial and secret together. The list of changed passes carries none in Apple's protocol: the
// device's own id, a long random word only that phone holds, answers serials alone, and a serial opens nothing.
//
// The push needs the Pass Type certificate as a TLS client certificate, which a Pages Function cannot present by itself:
// PASS_APNS is a binding (OPERATIONS-TODO.md, 2c), and without it nothing is pushed. A phone still asks when the rider
// pulls the back of the pass down.
const PASS_API = "/api/passes";
const APNS = "https://api.push.apple.com";
const _SERIAL = /^[A-Za-z0-9._-]{1,120}$/, _DEVICE = /^[A-Za-z0-9_-]{8,128}$/, _PUSH = /^[0-9A-Fa-f]{32,200}$/, _AUTH = /^[0-9a-f]{64}$/;

const _fetchT = (url, init, ms = 8000) => fetch(url, { ...init, signal: globalThis.AbortSignal.timeout(ms) });
// A function of the database. Throws on anything but an answer.
async function _rpc(env, key, fn, args, ms, head) {
  const r = await _fetchT(`${env.SUPABASE_URL || SUPA_DEFAULT}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: head || { apikey: key, ...keyAuth(key), "Content-Type": "application/json" }, body: JSON.stringify(args)
  }, ms);
  if (!r.ok) throw new Error(`${fn}: ${r.status}`);
  return r.status === 204 ? null : r.json();
}
// This pass on the list: {url, auth, serial, data} for _seal, or null (not applied, switched off, no answer): the pass is made all the same.
async function _issue(request, env, args, head) {
  if (env.PASS_UPDATES === "off" || !env.SUPABASE_ANON_KEY) return null;
  const at = new URL(request.url);
  if (at.protocol !== "https:") return null; // Apple takes no other
  try {
    const r = await _rpc(env, env.SUPABASE_ANON_KEY, "wpass_issue", { p_platform: "apple", ...args }, 2500, head);
    if (!r || r.ok !== true || !_AUTH.test(String(r.auth || "")) || !_SERIAL.test(String(r.serial || ""))) return null;
    return { url: at.origin + PASS_API, auth: r.auth, serial: r.serial, data: r.data };
  } catch (e) {
    return null;
  }
}

// ── The member card ──
// A Community Member's, and nobody else's (2027-01-01): the name, the rides level (the app's _mrTier), the title, the month
// they joined and the next ride they hold. Its code is the card's own (MMM-<16 hex>), which the staff scanner turns into the booking of the day.
const TIERS = [[0, "Newcomer"], [3, "Regular"], [10, "Pro"], [25, "Elite"], [50, "Legend"]];
async function memberPass(request, body, env, passTypeId, teamId) {
  const { customerId, token } = body;
  if (typeof customerId !== "string" || !customerId || typeof token !== "string" || !token) return json({ ok: false, error: "missing fields" }, 400);
  const lang = passLang(body.lang);
  const live = await _issue(request, env, { p_kind: "member", p_serial: null, p_id: customerId, p_token: token, p_lang: lang });
  // no list, no card: a member card that never changes would go on naming a ride long past
  if (!live || !live.data || live.data.member !== true) return json({ ok: false, error: "no card" }, 409);
  try {
    return _pkpass(await buildMemberPkpass(live.data, { live, lang, origin: new URL(request.url).origin, signer: await getSigner(env), passTypeId, teamId }), "member");
  } catch (e) {
    console.error("wallet-pass: sign failed", (e && e.stack) || e);
    return json({ ok: false, error: "sign failed" }, 500);
  }
}
function _pkpass(bytes, name, headers) {
  return new Response(bytes, { headers: { "Content-Type": "application/vnd.apple.pkpass", "Content-Disposition": `attachment; filename="${name}.pkpass"`, "Cache-Control": "no-store", ...headers } });
}
async function buildMemberPkpass(d, cfg) {
  const { pass, files } = lprojFiles((lang) => _memberPass(d, cfg, lang), passLang(cfg.lang));
  const art = Object.fromEntries(Object.entries(PASS_IMAGES).filter(([n]) => /^(icon|logo)/.test(n)));
  return _seal(pass, { ...art, ...files }, cfg.signer, cfg.live);
}
function _memberPass(d, cfg, lang) {
  const T = (s, ...a) => tr(lang, s, ...a);
  const skin = RIDES.saturday_member;
  const code = `MMM-${cfg.live.serial.slice(-16)}`;
  const member = d.member === true;
  const since = member && /^\d{4}-\d{2}$/.test(String(d.since || "")) ? fmtMonth(lang, `${d.since}-15`) : "";
  const tier = TIERS.filter((x) => (Number(d.rides) || 0) >= x[0]).pop()[1];
  const title = d.title && typeof d.title === "object" ? _pmText((lang === "ar" && d.title.ar) || d.title.en || d.title.ar, 40) : "";
  const sess = member && d.next && typeof d.next === "object" ? d.next : null;
  const clock = sess ? _sessTimes(sess) : null;
  const day = sess ? String(sess.session_date || "").slice(0, 10) : "";
  // when to turn up: the gathering of a ride that gathers, else the start
  const at = clock ? fmtTime(lang, _gathersTime(sess) ? clock.collectMin : clock.startMin) : "";
  const app = `${cfg.origin}/`;
  return {
    formatVersion: 1,
    passTypeIdentifier: cfg.passTypeId,
    teamIdentifier: cfg.teamId,
    serialNumber: cfg.live.serial,
    organizationName: "MicroMobility",
    description: T("MicroMobility member card"),
    foregroundColor: skin.fg,
    backgroundColor: skin.bg,
    labelColor: skin.label,
    sharingProhibited: true,
    ...member ? {} : { voided: true },
    barcodes: [{ format: "PKBarcodeFormatQR", message: code, messageEncoding: "iso-8859-1", altText: code }],
    barcode: { format: "PKBarcodeFormatQR", message: code, messageEncoding: "iso-8859-1", altText: code },
    generic: {
      headerFields: [],
      primaryFields: [{ key: "name", label: T("COMMUNITY MEMBER"), value: _pmText(d.name, 60) || "MicroMobility" }],
      secondaryFields: member ? [
        { key: "tier", label: T("LEVEL"), value: T(tier) },
        ...title ? [{ key: "title", label: T("TITLE"), value: title }] : []
      ] : [],
      auxiliaryFields: member ? [{ key: "next", label: T("NEXT RIDE"), value: sess ? [fmtDayShort(lang, day), at].filter(Boolean).join(" \xB7 ") : T("No ride booked") }, ...since ? [{ key: "since", label: T("MEMBER SINCE"), value: since }] : []] : [],
      backFields: [
        ...sess ? [{ key: "next_b", label: T("Next ride"), value: [_pmText(sess.title) || RIDES[_rideOf(sess)]?.venue || "", [fmtDayLong(lang, day), at].filter(Boolean).join(" \xB7 ")].filter(Boolean).join("\n") }] : [],
        { key: "app", label: T("Your bookings"), value: app, attributedValue: `<a href="${_attr(app)}">${T("Open MicroMobility Experiences")}</a>` },
        { key: "ref", label: T("Reference"), value: code }
      ]
    }
  };
}

// ── A pass drawn again from what the database holds (wpass_open) ──
// null: nothing to draw it from (a session deleted, a night that is over, a list taken down): the phone keeps what it has.
async function _rebuild(o, env, base) {
  const d = o.data || {}, cfg = { ...base, lang: passLang(o.lang) };
  if (o.kind === "member") return buildMemberPkpass(d, cfg);
  if (o.kind === "petromin") return d.r && d.r.session ? buildPetrominPkpass(d.r, cfg) : null;
  if (o.kind === "store") return d.pass ? buildStorePkpass(d.pass, { ...cfg, no: Number(d.no), key: String(d.key), origin: _soOrigin(env) }) : null;
  const sess = d.sess;
  if (!sess) return null;
  const rows = Array.isArray(d.rows) ? d.rows : [];
  const approvalRide = _isApprovalRide(sess);
  const held = rows.filter((r) => !["cancelled", "noshow", "removed", "waitlist"].includes(String(r.status || "")) && (!approvalRide || r.approval === "approved"));
  // the list was taken down after the pass was made: no news to tell, the app shows none either
  if (approvalRide && held.length && !_commPublished(sess) && !held.some((r) => r.partner)) return null;
  const off = !held.length || !!sess.cancelled_at || d.gone === true;
  const named = (list) => list.find((r) => r.id === d.booking) || list.find((r) => r.id === o.serial) || list[0];
  const b = named(held) || named(rows) || { id: o.serial, session_id: sess.id, session_date: sess.session_date, name: "" };
  const group = held.length ? held : [b];
  const { addons, known } = await _serverAddons(env.SUPABASE_URL || SUPA_DEFAULT, env.SUPABASE_ANON_KEY, group);
  const ids = new Set(group.map((r) => r.id));
  const lockers = (Array.isArray(d.lockers) ? d.lockers : []).filter((l) => !l.booking_id || ids.has(l.booking_id)).slice(0, 6)
    .map((l) => ({ code: l.code ? String(l.code).replace(/[^A-Za-z0-9]/g, "").slice(0, 8) : "", period: String(l.period || "") }));
  return buildPkpass(b, { ...cfg, group, sess, approvalRide, addons, addonsKnown: known, lockers, voided: off, member: d.member === true, serial: o.serial,
    bloodType: _rideOf(sess) === "blood" && b.blood_role !== "visitor" ? String(d.blood || "") : "" });
}

// ── Apple's web service: /api/passes/v1/... ──
let _logAt = 0, _logSpent = 0;
export async function passService(context) {
  const { request, env } = context;
  const url = new URL(request.url), m = request.method;
  const typeId = env.APPLE_PASS_TYPE_ID, KEY = env.SUPABASE_ANON_KEY;
  if (!configured(env) || !typeId || !env.APPLE_TEAM_ID || !KEY || env.PASS_UPDATES === "off") return _empty(404);
  let p;
  try { p = url.pathname.slice(PASS_API.length + 1).split("/").map(decodeURIComponent); } catch (e) { return _empty(404); }
  if (p[p.length - 1] === "") p.pop();
  if (p[0] !== "v1") return _empty(404);
  const auth = (/^ApplePass ([0-9a-f]{64})$/.exec(request.headers.get("authorization") || "") || [])[1] || "";
  try {
    if (p[1] === "log" && p.length === 2) {
      if (m !== "POST") return _empty(405);
      const now = Date.now();
      if (now - _logAt >= 60000) { _logAt = now; _logSpent = 0; }
      if (++_logSpent <= 20 && Number(request.headers.get("content-length") || 0) <= 8192) {
        const b = await request.json().catch(() => null);
        // a phone's own words, from anyone: short, one line, and no serial, secret or device in them
        for (const l of (b && Array.isArray(b.logs) ? b.logs : []).slice(0, 5)) console.warn("wallet-pass: device log", String(l).replace(/\s+/g, " ").replace(/[A-Za-z0-9_-]{16,}/g, "…").slice(0, 300));
      }
      return _empty(200);
    }
    if (p[1] === "devices" && p[3] === "registrations" && (p.length === 5 || p.length === 6)) {
      const dev = p[2], serial = p[5];
      if (p[4] !== typeId || !_DEVICE.test(dev)) return _empty(404);
      if (p.length === 5) {
        if (m !== "GET") return _empty(405);
        const since = url.searchParams.get("passesUpdatedSince");
        const r = await _rpc(env, KEY, "wpass_changed", { p_device: dev, p_since: /^\d{1,15}$/.test(since || "") ? since : null });
        return r && Array.isArray(r.serials) && r.serials.length ? json({ serialNumbers: r.serials, lastUpdated: String(r.last) }) : _empty(204);
      }
      if (m !== "POST" && m !== "DELETE") return _empty(405);
      if (!auth || !_SERIAL.test(serial)) return _empty(401);
      if (m === "DELETE") return _empty((await _rpc(env, KEY, "wpass_unregister", { p_serial: serial, p_auth: auth, p_device: dev })) === true ? 200 : 401);
      const b = await request.json().catch(() => null);
      const push = b && typeof b.pushToken === "string" ? b.pushToken : "";
      if (!_PUSH.test(push)) return _empty(400);
      const r = await _rpc(env, KEY, "wpass_register", { p_serial: serial, p_auth: auth, p_device: dev, p_push: push });
      return _empty(r === "created" ? 201 : r === "exists" ? 200 : r === "bad" ? 400 : 401);
    }
    if (p[1] === "passes" && p.length === 4) {
      if (m !== "GET") return _empty(405);
      if (p[2] !== typeId || !auth || !_SERIAL.test(p[3])) return _empty(401);
      const o = await _rpc(env, KEY, "wpass_open", { p_serial: p[3], p_auth: auth });
      if (!o || o.ok !== true) return _empty(401);
      // The header counts whole seconds. In the second of the change itself the pass is dated one back, so a second change
      // in that same second is not taken for the first.
      const at = Math.min(Math.floor(Number(o.changed) / 1000), Math.floor(Date.now() / 1000) - 1);
      const have = Date.parse(request.headers.get("if-modified-since") || "");
      if (Number.isFinite(have) && Math.floor(have / 1000) >= at) return _empty(304);
      const bytes = await _rebuild(o, env, { live: { url: url.origin + PASS_API, auth, serial: o.serial }, origin: url.origin, signer: await getSigner(env), passTypeId: typeId, teamId: env.APPLE_TEAM_ID });
      return bytes ? _pkpass(bytes, "pass", { "Last-Modified": new Date(at * 1000).toUTCString() }) : _empty(304);
    }
    return _empty(404);
  } catch (e) {
    console.error("wallet-pass: web service", (e && e.message) || "error"); // never the path: it names the pass and the phone
    return _empty(503); // Wallet asks again later
  }
}
const _empty = (status) => new Response(null, { status, headers: { "Cache-Control": "no-store" } });

// ── The empty push: "ask again" ──
// Called by the database once a minute while something waits (_wpass_tick), with the drain's secret in x-drain-key. Unlike
// push-send's drain the secret is required: without PUSH_DRAIN_KEY nothing is sent. APNS_MAX calls, inside the
// platform's 50 subrequests a request; what is left waits for the next minute.
const APNS_MAX = 40;
async function drainPasses(request, env, topic) {
  const SERVICE = env.SUPABASE_SERVICE_KEY;
  if (!env.PUSH_DRAIN_KEY || !SERVICE || !env.PASS_APNS || typeof env.PASS_APNS.fetch !== "function" || env.PASS_UPDATES === "off") return json({ ok: false, skipped: "not configured" }, 501);
  if (!_sameText(request.headers.get("x-drain-key") || "", String(env.PUSH_DRAIN_KEY))) return json({ ok: false, error: "forbidden" }, 403);
  let rows;
  try { rows = await _rpc(env, SERVICE, "wpass_batch", { p_platform: "apple", p_limit: 20 }); } catch (e) { return json({ ok: false, error: "lookup failed" }, 502); }
  const done = [], back = [], dead = [];
  let spent = 0, sent = 0, stop = false;
  for (const w of Array.isArray(rows) ? rows : []) {
    const devices = Array.isArray(w.devices) ? w.devices : [];
    // the first pass always goes; one that does not fit any more waits for the next minute
    if (stop || (spent && spent + devices.length > APNS_MAX)) { back.push(w.serial); continue; }
    spent += devices.length;
    const out = await Promise.all(devices.map((d) => _apnsPush(env, topic, d.token)));
    out.forEach((r, i) => { if (r === "gone") dead.push(devices[i]); if (r === "sent") sent++; if (r === "refused") stop = true; });
    if (out.some((r) => r === "later" || r === "refused")) back.push(w.serial);
    else done.push({ serial: w.serial, sig: w.sig, changed: w.changed });
  }
  try { if (done.length || back.length || dead.length) await _rpc(env, SERVICE, "wpass_done", { p_platform: "apple", p_done: done, p_back: back, p_dead: dead }); }
  catch (e) { return json({ ok: false, error: "not recorded" }, 502); } // the claims lapse in three minutes and the passes are asked for again
  return json({ ok: !stop, sent, waiting: back.length });
}
// sent; gone (the phone no longer takes it); refused (our certificate or topic: the same for every phone); later.
async function _apnsPush(env, topic, token) {
  if (!_PUSH.test(String(token || ""))) return "gone";
  try {
    const r = await env.PASS_APNS.fetch(`${APNS}/3/device/${token}`, {
      method: "POST", headers: { "apns-topic": topic, "apns-push-type": "background", "apns-priority": "5", "Content-Type": "application/json" }, body: "{}", signal: globalThis.AbortSignal.timeout(8000)
    });
    if (r.status === 200) return "sent";
    const reason = String(((await r.json().catch(() => null)) || {}).reason || "").replace(/[^A-Za-z]/g, "").slice(0, 40);
    if (r.status === 410 || reason === "BadDeviceToken" || reason === "DeviceTokenNotForTopic") return "gone";
    console.error("wallet-pass: apns", r.status, reason);
    return r.status === 429 || r.status >= 500 ? "later" : "refused";
  } catch (e) {
    return "later";
  }
}
// Equal texts, compared in a time that does not depend on where they first differ (push-send.js sameText).
function _sameText(a, b) {
  const x = strBytes(a), y = strBytes(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}
