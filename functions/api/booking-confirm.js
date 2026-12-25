// Sends a booking-confirmation email via Brevo (free tier, 300/day). Activates only
// when BREVO_API_KEY + BREVO_SENDER are set as Cloudflare Pages env vars; until then
// it's a no-op so calling it is always safe.
//
// Abuse-safe: it does NOT trust a client-supplied email. It re-reads the booking
// through the my_bookings RPC using the caller's own customer id + session token, so
// it only ever emails the address stored on a booking the caller actually owns.
// Every upstream ask has a time limit (full review 2026-12-22): a slow service ends as an error answer, not a hang.
// A legacy key is a token and goes in Authorization too; a publishable or secret key (sb_...) goes in apikey alone (2026-12-26).
const keyAuth = (k) => (String(k).startsWith('eyJ') ? { Authorization: `Bearer ${k}` } : {});
const fetchT = (url, init) => fetch(url, { ...init, signal: globalThis.AbortSignal.timeout(8000) });

export async function onRequestPost(context) {
  const { request, env } = context;
  // No email to riders for now (owner rule, 2026-11-08), even when Brevo keys are set.
  // The text below also says "confirmed" with a number for waitlisted, unapproved and
  // non-bike bookings, so it must not go out as it is.
  if (env.RIDER_EMAIL !== 'on') return json({ ok: false, skipped: 'no rider email' });
  if (!env.BREVO_API_KEY || !env.BREVO_SENDER) {
    return json({ ok: false, skipped: 'not configured' }); // no-op until keys are set
  }
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'bad body' }, 400); }
  const { customerId, token, bookingId } = body || {};
  if (!customerId || !token || !bookingId) return json({ ok: false, error: 'missing fields' }, 400);

  const SUPA = env.SUPABASE_URL || 'https://qpffkzmsfyilicwcsszz.supabase.co';
  const ANON = env.SUPABASE_ANON_KEY;
  if (!ANON) return json({ ok: false, error: 'no anon key' }, 500);

  // Verify ownership + fetch the real booking via the token-checked RPC.
  const rpc = await fetchT(`${SUPA}/rest/v1/rpc/my_bookings?id=eq.${encodeURIComponent(String(bookingId))}`, { // this booking only, not the rider's whole history
    method: 'POST',
    headers: { apikey: ANON, ...keyAuth(ANON), 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_id: customerId, p_token: token }),
  });
  if (!rpc.ok) return json({ ok: false, error: 'lookup failed' }, 502);
  const rows = await rpc.json();
  const b = Array.isArray(rows) ? rows.find((r) => r.id === bookingId) : null;
  if (!b || !b.email) return json({ ok: false, error: 'not found' }, 404);
  // An unpaid Arena Heros place has no number yet (the owner, 2026-11-02: nothing until they pay).
  if (/-ah(-|$)/.test(String(b.session_id || '')) && !b.paid) return json({ ok: true, skipped: true });

  const when = `${b.session_day || ''} ${b.session_date || ''}`.trim();
  const send = await fetchT('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'MicroMobility', email: env.BREVO_SENDER },
      to: [{ email: b.email, name: b.name || undefined }],
      subject: `Booking confirmed — #${b.queue_num}`,
      htmlContent:
        `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto">` +
        `<h2 style="color:#0a7">MicroMobility — booking confirmed</h2>` +
        `<p>Hi ${escapeHtml(b.name || 'there')}, your bicycle rental is booked.</p>` +
        `<p><b>Booking #${escapeHtml(String(b.queue_num))}</b><br>${escapeHtml(when)}</p>` +
        `<p>See you at the Jeddah Corniche Circuit!</p></div>`,
    }),
  });
  return json({ ok: send.ok });
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'Cross-Origin-Resource-Policy': 'same-origin' } });
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
