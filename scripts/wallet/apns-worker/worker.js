// The one thing a Cloudflare Pages Function cannot do by itself: call Apple's push server with the Pass Type certificate as
// its TLS client certificate. This small Worker holds the certificate (the mTLS binding APNS_CERT, wrangler.toml) and has no public
// address: only the Pages project reaches it, through a service binding named PASS_APNS. Set-up: OPERATIONS-TODO.md, 2c.
// It passes on one kind of call, the empty "this pass changed" push, and nothing else.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'POST' || url.origin !== 'https://api.push.apple.com' || !/^\/3\/device\/[0-9A-Fa-f]{32,200}$/.test(url.pathname)) return new Response(null, { status: 404 });
    const headers = { 'Content-Type': 'application/json' };
    for (const h of ['apns-topic', 'apns-push-type', 'apns-priority']) { const v = request.headers.get(h); if (v) headers[h] = v; }
    return env.APNS_CERT.fetch(url.href, { method: 'POST', headers, body: '{}' });
  },
};
