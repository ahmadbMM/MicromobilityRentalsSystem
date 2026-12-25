// After a release: is the site serving the build it should? (25 December 2026)
//   node scripts/check-live.mjs                                  the live site against dist/ (npm run build:html, assemble-dist)
//   node scripts/check-live.mjs https://<address> <folder>       another address, another built folder
// It compares the build's mark (<meta name="mm-build">, by which a phone learns of a release) in the page and in the
// service worker with the built ones, and reads app.js, app.css and staff.js as a browser that takes brotli, one that takes
// gzip and one that takes neither would: each must unpack to the very file that was built. Read-only; exit code 1 on a difference.
import { readFile } from 'node:fs/promises';
import { get as httpsGet } from 'node:https';
import { get as httpGet } from 'node:http';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { join } from 'node:path';

const base = String(process.argv[2] || 'https://experiences.micromobility.sa').replace(/\/+$/, '');
const dist = process.argv[3] || 'dist';
const ask = (path, enc, more = {}) => new Promise((res, rej) => {
  const r = (base.startsWith('https:') ? httpsGet : httpGet)(base + path, { headers: { ...(enc ? { 'accept-encoding': enc } : {}), 'cache-control': 'no-cache', ...more }, timeout: 20000 }, (m) => {
    const b = []; m.on('data', (d) => b.push(d)); m.on('error', rej); m.on('end', () => res({ status: m.statusCode, h: m.headers, raw: Buffer.concat(b) }));
  });
  r.on('error', rej); r.on('timeout', () => r.destroy(new Error('no answer in 20 s')));
});
const open = (a) => (a.h['content-encoding'] === 'br' ? brotliDecompressSync(a.raw) : a.h['content-encoding'] === 'gzip' ? gunzipSync(a.raw) : a.raw);
let bad = 0;
const say = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'BAD '} ${text}`); };
// Worth a look, and no reason to call a release that serves the right files a failed one (GitHub shows ::warning:: on the run).
const note = (text) => console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : 'NOTE '}${text}`);

const html = await readFile(join(dist, 'index.html'), 'utf8');
const markOf = (s) => (s.match(/<meta name="mm-build" content="([a-f0-9]{10})"/) || [])[1] || '(none)';
const mark = markOf(html), v = (f) => (html.match(new RegExp(`/${f.replace('.', '\\.')}\\?v=([a-f0-9]{10})`)) || [])[1] || mark;
const root = await ask('/', 'gzip');
// A release that puts the site on hold (MM_HOLD, functions/_middleware.js) answers / and /api with the hold on purpose.
const hold = root.status === 503 && root.h['x-mm-hold'] === '1';
const page = markOf(open(root).toString('utf8'));
if (hold) note('the site is on hold (MM_HOLD): its page carries no mark to compare');
else say(page === mark && mark !== '(none)', `the page's mark is ${page}, built ${mark}`);
const sw = (open(await ask('/service-worker.js', 'gzip')).toString('utf8').match(/const CACHE = 'mmcq-([a-f0-9]{10})'/) || [])[1] || '(none)';
say(sw === mark, `the worker's mark is ${sw}, built ${mark}`);
// The files only once the page and the worker are this build's. Cloudflare keeps what a ?v= address answered for a year, on
// the site's own address too: asked while the last release still answers, it would keep the OLD file under the NEW address and
// hand it to every rider near it. So they are asked by an address of this run's own first, and by the riders' last.
if (bad) { console.log('not this build yet: its files are not asked for'); process.exit(1); }
const own = `&check=${Date.now().toString(36)}`;
for (const f of ['app.js', 'app.css', 'staff.js']) {
  const want = await readFile(join(dist, f));
  for (const enc of ['br', 'gzip', '']) {
    try {
      const a = await ask(`/${f}?v=${v(f)}${own}`, enc), e = a.h['content-encoding'] || 'plain';
      const fits = enc === 'br' || e !== 'br'; // never brotli to a client that did not ask for it
      say(a.status === 200 && fits && open(a).equals(want), `${f} for a browser that takes ${enc || 'nothing'}: ${a.status}, ${e}, ${a.raw.length} bytes`);
      if (enc !== 'br') continue;
      if (e !== 'br' || !a.raw.equals(await readFile(join(dist, `${f}.br`)))) note(`${f} does not go out as the packed copy (MM_PLAIN, or the packed copy is not reached)`);
      const again = a.h.etag ? (await ask(`/${f}?v=${v(f)}${own}`, enc, { 'if-none-match': a.h.etag })).status : 0;
      if (again !== 304) note(`${f} ${a.h.etag ? `asked again with its ETag answers ${again}, not 304` : 'carries no ETag'}: each phone fetches it twice on a first visit`);
    } catch (err) { say(false, `${f} for a browser that takes ${enc || 'nothing'}: ${err.message}`); }
  }
}
if (!bad) for (const f of ['app.js', 'app.css']) {
  const a = await ask(`/${f}?v=${v(f)}`, 'br');
  say(a.status === 200 && open(a).equals(await readFile(join(dist, f))), `${f} at the address the page names: ${a.status} (another build's file here: purge the cache in Cloudflare, Caching > Purge Everything)`);
}
const key = await ask('/api/push-key', '');
if (!hold) say(key.status === 200 || key.status === 204, `notifications are ${key.status === 200 ? 'ON' : 'off'} (/api/push-key ${key.status})`);
process.exitCode = bad ? 1 : 0;
