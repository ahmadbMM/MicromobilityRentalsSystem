// Draws every MicroMobility logo file from the two official vectors, so no copy is ever redrawn by hand (the user,
// 2027-01-01: "change micromobility logo to the new one everywhere possible"):
//   assets/logo-stack.svg (-white on dark)  the logo: the mark, the name in two lines, the TM, green #70C175
//   assets/tag-mm.svg                        the mark alone, for the places too small for the name
//   node scripts/logo-files.mjs [<mm-platform checkout>]     needs cwebp on the PATH
// With the website's checkout named, its copies and the portals' and forms' are written too. The Wallet passes' logos are
// written into scripts/wallet/pass-images.js: run npm run build:wallet after. Not part of any build.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../', import.meta.url)), WEB = process.argv[2] ? path.resolve(process.argv[2]) : '';
const GREEN = '#70C175';
const read = (p) => fs.readFileSync(path.join(APP, p), 'utf8');
const inner = (s) => /<svg [^>]*>([\s\S]*)<\/svg>/.exec(s)[1];
const STACK = { ink: inner(read('assets/logo-stack.svg')), white: inner(read('assets/logo-stack-white.svg')) }, SW = 323, SH = 464;
const MARK = inner(read('assets/tag-mm.svg')).replace('<path ', `<path fill="${GREEN}" `), MX = 340, MY = 271, MW = 491, MH = 435;
// Drawn h high in a W x H picture, centred.
const stack = (ink, W, H, h) => `<svg x="${(W - (h * SW) / SH) / 2}" y="${(H - h) / 2}" width="${(h * SW) / SH}" height="${h}" viewBox="0 0 ${SW} ${SH}">${STACK[ink]}</svg>`;
const mark = (W, H, w) => `<svg x="${(W - w) / 2}" y="${(H - (w * MH) / MW) / 2}" width="${w}" height="${(w * MH) / MW}" viewBox="${MX} ${MY} ${MW} ${MH}">${MARK}</svg>`;
const words = (W, H) => { // the name alone, in the green
  const g = STACK.ink.slice(STACK.ink.indexOf('<g fill="#000"')).replace('fill="#000"', `fill="${GREEN}"`);
  return `<svg x="0" y="0" width="${W}" height="${H}" viewBox="0 304 ${SW} 160">${g}</svg>`;
};
const browser = await chromium.launch(), page = await browser.newPage();
async function png(W, H, body, bg) {
  await page.setViewportSize({ width: W, height: H });
  await page.setContent(`<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" style="display:block">${bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : ''}${body}</svg></body>`);
  return page.screenshot({ omitBackground: !bg, clip: { x: 0, y: 0, width: W, height: H } });
}
function webp(buf) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mmlogo-')), a = path.join(d, 'a.png'), b = path.join(d, 'b.webp');
  fs.writeFileSync(a, buf); execFileSync('cwebp', ['-quiet', '-lossless', '-z', '9', a, '-o', b]);
  const out = fs.readFileSync(b); fs.rmSync(d, { recursive: true }); return out;
}
function ico(list) { // [side, png]
  const head = Buffer.alloc(6 + 16 * list.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(list.length, 4);
  let at = head.length;
  list.forEach(([s, p], i) => { const e = 6 + 16 * i; head.writeUInt8(s, e); head.writeUInt8(s, e + 1); head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(p.length, e + 8); head.writeUInt32LE(at, e + 12); at += p.length; });
  return Buffer.concat([head, ...list.map((x) => x[1])]);
}
const put = (root, files, buf) => { if (root) for (const f of files) { if (!fs.existsSync(path.join(root, path.dirname(f)))) throw new Error('no folder for ' + f); fs.writeFileSync(path.join(root, f), buf); } };

const LW = 246, LH = 352, lp = 2; // the logo's own files: no empty margin but 2 px, so a height in CSS is the logo's
const dark = await png(LW, LH, stack('ink', LW, LH, LH - 2 * lp)), light = await png(LW, LH, stack('white', LW, LH, LH - 2 * lp));
const mk = await png(205, 184, mark(205, 184, 201)), fav = await png(96, 96, mark(96, 96, 88));
const share = await png(1200, 630, stack('ink', 1200, 630, 430), '#fff'), name = await png(256, 127, words(256, 127));
const small = []; for (const s of [16, 32, 48]) small.push([s, await png(s, s, mark(s, s, s > 16 ? s - 2 : s))]);
const icons = ico(small);
// A home screen's icon: the logo on black, inside the middle circle Android always keeps
const home = {}; for (const s of [180, 192, 512]) home[s] = await png(s, s, stack('white', s, s, s * (s === 180 ? 0.76 : 0.64)), '#0a0a0a');

put(APP, ['logo-dark.png'], dark); put(APP, ['logo-dark.webp'], webp(dark)); put(APP, ['logo.png'], light); put(APP, ['logo.webp'], webp(light));
put(APP, ['logo-mark-dark.png'], mk); put(APP, ['logo-mark-dark.webp'], webp(mk));
put(APP, ['favicon.png'], fav); put(APP, ['favicon.ico'], icons); put(APP, ['og-image.png'], share); put(APP, ['brand.png'], name);
put(APP, ['apple-touch-icon.png'], home[180]); put(APP, ['icon-192.png'], home[192]); put(APP, ['icon-512.png'], home[512]);
// Google draws a pass's logo inside a circle: a square of its own, the logo clear of the circle's edge
put(APP, ['logo-round.png'], await png(660, 660, stack('white', 660, 660, 470)));

put(WEB, ['apps/web/public/site/logo-dark.png', 'apps/vendors/static/site/logo-dark.png'], dark);
put(WEB, ['apps/web/public/site/logo-dark.webp'], webp(dark)); put(WEB, ['apps/web/public/site/logo.webp'], webp(light));
put(WEB, ['apps/web/public/site/logo-mark-dark.png', 'apps/web/public/site/logo-mark.png', 'apps/vendors/static/site/logo-mark-dark.png', 'apps/volunteers/static/site/logo-mark-dark.png', 'apps/web/public/forms/petromin/logo-mark.png', 'forms/community/design/logo-mark.png', 'forms/petromin/design/logo-mark.png'], mk);
put(WEB, ['apps/web/public/site/logo-mark-dark.webp', 'apps/web/public/site/logo-mark.webp'], webp(mk));
put(WEB, ['apps/web/src/app/icon.png', 'apps/vendors/static/favicon.png', 'apps/volunteers/static/favicon.png', ...['community', 'farmhouse', 'lockers', 'petromin', 'saturday'].map((f) => `forms/${f}/design/favicon.png`)], fav);
put(WEB, ['apps/vendors/static/favicon.ico', 'apps/volunteers/static/favicon.ico'], icons); // the website's own .ico and the home screen icons: its scripts/make-icons.mjs
put(WEB, ['apps/web/public/share/logo.png', 'apps/web/public/ask/og-image.png', 'apps/web/public/community/registration/og-image.png', 'forms/community/design/og-image.png'], share);
put(WEB, ['apps/web/public/site/brand-wordmark.png', 'apps/web/public/b/assets/brand.png', 'apps/vendors/static/site/brand-wordmark.png'], name);

// The Apple passes: PASS_IMAGES (icon and the white-lettered logo) and the two sets that carry the dark-lettered one
const PI = path.join(APP, 'scripts/wallet/pass-images.js'); let src = fs.readFileSync(PI, 'utf8');
const swap = (set, file, buf) => {
  const a = src.indexOf(`export const ${set} = {`), z = src.indexOf('\n}', a), k = `"${file}": "`, i = src.indexOf(k, a);
  if (a < 0 || i < 0 || i > z) throw new Error(`pass-images: no ${file} in ${set}`);
  const from = i + k.length; src = src.slice(0, from) + buf.toString('base64') + src.slice(src.indexOf('"', from));
};
for (const n of [1, 2, 3]) {
  const x = n > 1 ? `@${n}x` : '', w = 35 * n, h = 50 * n;
  swap('PASS_IMAGES', `logo${x}.png`, await png(w, h, stack('white', w, h, h)));
  const d = await png(w, h, stack('ink', w, h, h));
  for (const s of ['EXPERIENCES_IMAGES', 'EVENT_IMAGES']) swap(s, `logo${x}.png`, d);
  swap('PASS_IMAGES', `icon${x}.png`, await png(29 * n, 29 * n, mark(29 * n, 29 * n, 27 * n)));
}
fs.writeFileSync(PI, src);
await browser.close();
console.log('The logo files are written' + (WEB ? ', the website’s too' : ''));
