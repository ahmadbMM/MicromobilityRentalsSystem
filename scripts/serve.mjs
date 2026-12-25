// Serves the repo root the way Cloudflare Pages with functions/_middleware.js does, for the
// Playwright suite and `npm run serve`. Python's http.server, which did this before, knew nothing
// of the app's own addresses (2026-09-27): a reload on /bookings was a 404 there, and every spec
// that reloads the page failed on the address alone. So, as on Pages:
//   - a file is served as it is, with its type;
//   - /index.html answers 308 to /, and a directory answers with its index.html (/staff/);
//   - one of the app's own addresses (APP_ROUTE, the same list as the middleware, the service
//     worker and the router in app.src.html) is answered with the app: index.html, status 200;
//   - anything else is 404.html, status 404.
// Nothing here is deployed; production runs the middleware itself.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { lazyModules, wholeModule } from './cut-words.mjs';

const PORT = Number(process.argv[2] || process.env.PW_PORT || 4173);
const ROOT = process.cwd();
const APP_ROUTE = /^\/(?:leaderboard|results|survey|reset|reserve|my-bookings|account|members|signup|bookings|saturday-ride|waitlist|sessions|dashboard|sales|inventory|workshop|customers|community|people|badge-requests|ask|testimonials|surveys|race-results|chat|safety|forgot-password|care|marketplace|reports|lockers|store|payments|custom-bikes|merch-orders|ambassadors|volunteers|vendors|website|messages|analytics|history|team|settings)(?:\/[a-z0-9-]+){0,2}\/?$/;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
  '.pdf': 'application/pdf', '.map': 'application/json',
};

async function file(rel) {
  const abs = normalize(join(ROOT, rel));
  if (!abs.startsWith(ROOT + sep) && abs !== ROOT) return null;
  try {
    const s = await stat(abs);
    if (s.isDirectory()) return { dir: true };
    return { body: await readFile(abs), type: TYPES[extname(abs).toLowerCase()] || 'application/octet-stream', size: s.size, mtime: s.mtimeMs };
  } catch { return null; }
}

// _headers, as Pages applies it: every rule whose path matches adds its headers (values of one
// header from several rules are joined), so the suite runs under the site's real policy - the
// Content-Security-Policy above all, which since 2026-09-27 allows no inline script.
const RULES = (await readFile(join(ROOT, '_headers'), 'utf8').catch(() => '')).split('\n').reduce((rules, raw) => {
  const line = raw.replace(/#.*$/, '').trimEnd();
  if (!line.trim()) return rules;
  if (!/^\s/.test(raw)) rules.push({ path: line.trim(), headers: [] });
  else if (rules.length) { const i = line.indexOf(':'); if (i > 0) rules[rules.length - 1].headers.push([line.slice(0, i).trim().toLowerCase(), line.slice(i + 1).trim()]); }
  return rules;
}, []);
const matches = (pattern, path) => pattern === '/*' ? true : pattern.endsWith('/*') ? path.startsWith(pattern.slice(0, -1)) : pattern.startsWith('/*.') ? path.endsWith(pattern.slice(2)) : path === pattern;
// Pages matches a rule against the address asked for; the file behind it (/ answers with index.html)
// is matched too, so the /index.html rules keep applying here as they did.
function siteHeaders(path, asked) {
  const h = {};
  for (const r of RULES) if (matches(r.path, path) || (asked && asked !== path && matches(r.path, asked))) for (const [k, v] of r.headers) h[k] = h[k] ? `${h[k]}, ${v}` : v;
  if (process.env.SERVE_CSP === 'off') delete h['content-security-policy']; // the iPhone run only (playwright.config.ts)
  return h;
}

// The lazy modules (member-hub.js ...) are whole here, and hand their tables over as the shipped ones do, so the words of the
// rider-only languages (i18n/rows/, scripts/cut-words.mjs) reach the page. Read once per module, again when it is saved.
const MODULES = new Set(lazyModules(await readFile(join(ROOT, 'app.src.html'), 'utf8').catch(() => '')).map((m) => m.name));
const whole = new Map();
function moduleOf(name, hit) {
  const at = whole.get(name);
  if (at && at.mtime === hit.mtime) return at;
  const w = { mtime: hit.mtime, ...wholeModule(name, hit.body.toString('utf8')) };
  whole.set(name, w);
  return w;
}

// A rider's own ticket page (/t/) has headers of its own, from the middleware itself.
const { ticketHeaders } = await import(pathToFileURL(join(ROOT, 'functions/_middleware.js')).href).catch(() => ({}));
const send = (res, status, body, type, extra = {}, path = '', asked = '') => {
  let h = { 'content-type': type, 'cache-control': 'no-cache', ...siteHeaders(path, asked), ...extra };
  if (ticketHeaders && path.startsWith('/t/')) h = Object.fromEntries(ticketHeaders(new Headers(h), asked || path));
  res.writeHead(status, h);
  res.end(body);
};

createServer(async (req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url || '/', 'http://x').pathname); } catch { send(res, 400, 'Bad request', 'text/plain'); return; }
  if (path === '/index.html') { res.writeHead(308, { location: '/' }); res.end(); return; }
  // Two answers of the live site this folder has no file for: notifications are off (functions/api/push-key.js), and the
  // words of the lazy modules, which only dist/ holds apart (scripts/cut-words.mjs) - here they are made of the whole module.
  if (path === '/api/push-key') { res.writeHead(204, { 'cache-control': 'no-store' }); res.end(); return; }
  const words = /^\/lang\/m-([a-z-]+)-([a-z]{2})\.js$/.exec(path);
  if (words && !(await file(path))) {
    const src = MODULES.has(words[1]) ? await file(`/${words[1]}.js`) : null;
    send(res, 200, (src && moduleOf(words[1], src).files[words[2]]) || '', TYPES['.js'], {}, path); return;
  }
  const wanted = path === '/' ? '/index.html' : path.endsWith('/') ? path + 'index.html' : path;
  let hit = await file(wanted);
  if (hit && hit.dir) { res.writeHead(301, { location: path + '/' }); res.end(); return; } // as Pages (and Python) do
  if (!hit && APP_ROUTE.test(path)) hit = await file('/index.html'); // the middleware's fallback
  if (!hit) { const nf = await file('/404.html'); send(res, 404, nf ? nf.body : 'Not found', nf ? nf.type : 'text/plain', {}, '/404.html'); return; }
  const mod = /^\/([a-z-]+)\.js$/.exec(wanted);
  if (mod && MODULES.has(mod[1]) && hit.body) { const body = Buffer.from(moduleOf(mod[1], hit).code); hit = { ...hit, body, size: body.length }; }
  if (req.method === 'HEAD') { res.writeHead(200, { 'content-type': hit.type, 'content-length': hit.size }); res.end(); return; }
  send(res, 200, hit.body, hit.type, { etag: `"${hit.size}-${Math.floor(hit.mtime)}"` }, wanted, path);
}).listen(PORT, '127.0.0.1', () => console.log(`serve: http://127.0.0.1:${PORT}/ (${ROOT})`));
