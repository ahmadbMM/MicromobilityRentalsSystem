// Assembles dist/ as the exact set of files the production site serves, so the
// CI gated deploy (wrangler pages deploy dist) ships the SAME thing Cloudflare's
// git integration serves from the repo root — no more, no less.
//
// Run AFTER build:html (which regenerates index.html from app.src.html). Internal
// files (app.src.html, *.sql, *.md, tests/, scripts/, configs) are deliberately
// NOT copied, so the deployed artifact can't leak them even without the middleware.
import { rm, mkdir, copyFile, cp, access, readFile, writeFile } from 'node:fs/promises';
import CleanCSS from 'clean-css';
import { minify as terserMinify } from 'terser';
import { gzipSync } from 'node:zlib';
import { gateHover } from './split-staff.mjs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

// Files copied verbatim from repo root. Exported: scripts/build-html.mjs hashes what the service
// worker serves cache-first into its cache name from these same two lists, so the site that
// ships and the files the worker's cache name covers cannot drift apart.
export const FILES = [
  'index.html', 'app.js', 'member-hub.js', 'member-ask.js', 'route-page.js', 'distance-board.js', 'calendar-feed.js', 'learn-ladder.js', 'lap-page.js', 'bike-report.js', 'rider-help.js', 'rider-testimonial.js', 'rider-safety.js', 'rider-results.js', 'staff-results.js', 'rider-merch.js', 'rider-survey.js', 'rider-updates.js', 'badge-share.js', 'app.css', 'styles.css', 'staff.js', 'service-worker.js', 'manifest.json', '404.html', // app.js, app.css: the customer half and its stylesheet, written minified by build-html
  'report.css', 'receipt.css', // the print windows' stylesheets (_reportShell, _ctPrintReceipt)
  'certificate.css', // the volunteer certificate's; its markup is assets/certificate.html (certificate/README.md)
  '404.css', // the 404 page's
  'display.html', 'display.js', 'display.css', // the bike collection areas' TVs (2026-11-21, migration 20261121120000; the Android TV app in android-tv/ opens /display)
  'helper-path.js', // the Helper path card's own file, hand-written as member-hub.js is; fetched by members on Account (_hpShow)
  'company-challenge.js', // Account > Company challenge's own file, fetched when that page opens (F26)
  '_headers', '_redirects',
  'robots.txt', 'sitemap.xml',
  '.well-known/security.txt', // where to report a security problem (scripts/check-security-txt.mjs keeps it in date)
  'tt-probe.js', // the Trusted Types trial, asked for only by the pages functions/_middleware.js samples (MM_TT_REPORT)
  'brand.png', 'hero.webp', 'icon-192.png', 'icon-512.png', 'logo.png', 'apple-touch-icon.png',
  'favicon.png', // the tab icon, shared with the partner form and the new site
  // referenced by the app + service-worker SHELL — missing any of these breaks cache.addAll on install
  'jcc.png', 'jcc-white.png', 'logo-dark.png', 'logo-mark-dark.png', 'og-image.png',
  // the same logos as lossless WebP, which the page itself uses (2026-10-01); the PNGs stay for links from elsewhere
  'logo.webp', 'logo-dark.webp', 'logo-mark-dark.webp', 'jcc.webp', 'jcc-white.webp',
];
// Directories copied recursively (functions/ MUST be inside dist for Pages Functions;
// vendor/ holds the self-hosted libraries; splash/ holds the iOS PWA launch screens).
// lang/ holds the build-generated translation packs the app fetches at runtime.
// assets/ holds the brand mark the loading state masks. cities/ holds one city list per
// country for the city-of-residence picker (scripts/build-cities.mjs).
// The .js files of FILES that build-html writes minified already; every other .js there is hand-written and minified here.
const BUILT_JS = new Set(['app.js', 'staff.js', 'service-worker.js']);
// The hand-written modules' summed gzip size, minified (2026-12-22: 316.5 KB locally, so 322).
// 322 -> 332 (2026-12-25): the full review's fixes in the modules themselves (My results, Members, Ask, the staff Results
// screen, the boards) came after the first figure: CI reads 328.9 KB. The same files went out as written until now, 401 KB.
const SIDE_BUDGET_KB = 332;
export const DIRS = ['functions', 'staff', 'staff-parts', 'rider-parts', 'vendor', 'splash', 'fonts', 'lang', 'assets', 'cities']; // staff-parts: the staff half's sections, written by build-html; rider-parts: the one-off events' steps and skins, the same way (2026-12-08)

// Which requests run functions/_middleware.js (2026-10-05). With no _routes.json every request did:
// one Function invocation per font, image and script on every page load. Excluded now: the asset
// directories and the root's own static files, all of which the middleware passes through untouched
// (tests/fix5-routes.spec.ts holds every committed file under them to that). Everything else still
// runs it: / and the app's own addresses (the hold, the 404 answered with the app, the staff host's
// noindex), /index.html, /api/*, /staff/ (the live host's redirect), /robots.txt and /sitemap.xml
// (the staff host's), /404.html, and any address the denylist exists to refuse. Rules follow
// Cloudflare's: "/dir/*" is /dir and everything under it, "/file" that file; a list may not overlap
// itself, 100 rules at most, 100 characters each (wrangler refuses the deploy otherwise).
// service-worker.js too (2026-11-09): on a former address (site.config.json formerOrigins) the
// middleware answers it with the worker that retires the old one; on the site's own it passes it on.
const ROUTES_KEEP_FILES = new Set(['index.html', '404.html', '_headers', '_redirects', 'robots.txt', 'sitemap.xml', 'service-worker.js', '.well-known/security.txt']);
const ROUTES_KEEP_DIRS = new Set(['functions', 'staff']);
export function routesJson() {
  return {
    version: 1,
    description: 'scripts/assemble-dist.mjs: static files skip functions/_middleware.js',
    include: ['/*'],
    exclude: [
      ...DIRS.filter((d) => !ROUTES_KEEP_DIRS.has(d)).map((d) => `/${d}/*`),
      ...FILES.filter((f) => !ROUTES_KEEP_FILES.has(f)).map((f) => `/${f}`),
    ],
  };
}

const exists = async (p) => { try { await access(p); return true; } catch { return false; } };

async function main() {
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });

  for (const f of FILES) {
    const src = join(root, f);
    if (!(await exists(src))) throw new Error(`assemble-dist: required file missing: ${f}`);
    await mkdir(dirname(join(dist, f)), { recursive: true });
    await copyFile(src, join(dist, f));
  }
  // The stylesheet ships minified: 396 KB in the repo, and it blocks the first paint. The source
  // stays readable; only the copy in dist/ is squeezed (level 1: whitespace and comments, no rule
  // merging, so what the browser applies is the same). Its ?v= hash is of the source, so a change
  // still renames the URL (scripts/build-html.mjs).
  // its :hover rules gated to a real pointer, as app.css's are (the same bytes build-html hashes for ?v=)
  const css = new CleanCSS({ level: 1 }).minify(gateHover(await readFile(join(root, 'styles.css'), 'utf8')).css);
  if (css.errors.length) throw new Error(`assemble-dist: styles.css did not minify: ${css.errors.join('; ')}`);
  await writeFile(join(dist, 'styles.css'), css.styles);
  console.log(`assemble-dist: styles.css ${css.stats.originalSize} -> ${css.stats.minifiedSize} bytes`);
  // The hand-written lazy modules (member-hub.js, rider-results.js, ...) ship minified too (full review 2026-12-22: they
  // went out as written, comments and all, 1.2 MB, with no size gate). The options build-html gives app.js and staff.js:
  // no compress, no top-level renames (they are classic scripts sharing the page's globals and its _on('fn') names).
  // Their ?v= hashes are of the sources, as styles.css's is. Their summed gzip size has its own budget,
  // SIDE_BUDGET_KB (SIZE_BUDGET_SIDE_KB in the environment moves it): raise it deliberately and say why in the commit.
  let sideIn = 0, sideOut = 0, sideGz = 0;
  for (const f of FILES.filter((x) => x.endsWith('.js') && !BUILT_JS.has(x))) {
    const code = await readFile(join(root, f), 'utf8');
    const min = await terserMinify(code, { compress: false, mangle: { toplevel: false }, format: { comments: false } });
    if (!min.code) throw new Error(`assemble-dist: ${f} did not minify`);
    await writeFile(join(dist, f), min.code);
    sideIn += Buffer.byteLength(code); sideOut += Buffer.byteLength(min.code); sideGz += gzipSync(min.code).length;
  }
  const sideKb = sideGz / 1024, sideLimit = Number(process.env.SIZE_BUDGET_SIDE_KB || SIDE_BUDGET_KB);
  console.log(`assemble-dist: hand-written modules ${sideIn} -> ${sideOut} bytes, ${sideKb.toFixed(1)} KB gzipped (budget ${sideLimit} KB)`);
  if (sideKb > sideLimit) throw new Error(`assemble-dist: the hand-written modules are ${sideKb.toFixed(1)} KB gzipped > ${sideLimit} KB. Trim what grew, or raise SIDE_BUDGET_KB deliberately and say why in the commit.`);
  for (const d of DIRS) {
    const src = join(root, d);
    // A missing directory fails as a missing file does (full review 2026-12-22): it was a warning, and the gated deploy
    // then shipped a site without its Functions, parts or packs.
    if (!(await exists(src))) throw new Error(`assemble-dist: required dir missing: ${d}/`);
    // No dotfile (.DS_Store, an editor's swap file): these directories skip the middleware now
    // (_routes.json below), and it was the middleware that refused hidden files (2026-10-05).
    await cp(src, join(dist, d), { recursive: true, filter: (p) => !basename(p).startsWith('.') });
  }
  if (!(await exists(join(dist, 'functions', '_middleware.js')))) throw new Error('assemble-dist: functions/_middleware.js missing from dist/');
  // dist/ only: a root served as it is keeps the middleware on every request.
  const routes = routesJson();
  await writeFile(join(dist, '_routes.json'), JSON.stringify(routes, null, 2) + '\n');
  console.log(`assemble-dist: wrote dist/ (${FILES.length} files + ${DIRS.length} dirs; _routes.json keeps ${routes.exclude.length} static paths off the middleware)`);
}

// Only when run as a script; importing the lists must not rebuild dist/.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
