// Whether this site sends notifications, and the public key a browser subscribes with (25 December 2026). The page asks once
// a rider is signed in (_pushKeyLoad in app.src.html): 200 {"key": "..."} when they are on, 204 when they are not. They are
// on when the Pages variables VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and SUPABASE_SERVICE_KEY, which push-send.js sends with,
// are all there and the two keys belong together: a public key that does not match its private one would let riders
// subscribe to messages no push service takes, and the two pasted the wrong way round must never reach a page.
// The browser keeps the answer: an hour while they are off, a day while they are on.
export async function onRequestGet({ env }) {
  if (await keysOk(env || {}).catch(() => false)) {
    return new Response(JSON.stringify({ key: env.VAPID_PUBLIC_KEY }), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400' },
    });
  }
  return new Response(null, { status: 204, headers: { 'cache-control': 'public, max-age=3600' } });
}

async function keysOk(env) {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, SUPABASE_SERVICE_KEY: service } = env;
  if (!pub || !priv || !service || !/^[A-Za-z0-9_-]{87}$/.test(pub)) return false;
  const point = bytes(pub); // an uncompressed P-256 point: 65 bytes, the first one 4
  if (point.length !== 65 || point[0] !== 4) return false;
  const ec = { name: 'ECDSA', namedCurve: 'P-256' }, how = { name: 'ECDSA', hash: 'SHA-256' }, text = new TextEncoder().encode('mm');
  const signer = await crypto.subtle.importKey('pkcs8', bytes(priv), ec, false, ['sign']);
  const reader = await crypto.subtle.importKey('raw', point, ec, false, ['verify']);
  return crypto.subtle.verify(how, reader, await crypto.subtle.sign(how, signer, text), text);
}

function bytes(b64url) {
  const b64 = String(b64url).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
}
