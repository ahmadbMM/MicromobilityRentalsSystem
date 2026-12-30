// The Wallet pass art of each event, drawn from its event-picker card's own CSS and assets (the owner,
// 2026-10-06: "make sure that the apple pass booking cards are themed the same way the event picker card is
// themed"): the strip (375 x 98 points) and the logo (inside 160 x 50) at @1x, @2x and @3x, as PNG files named
// <theme>-strip[@2x|@3x].png / <theme>-logo... in the folder given. Not part of any build: run it when a card's
// look changes, then put each file's base64 in pass-images.js (RIDE_IMAGES) and npm run build:wallet.
//   node scripts/wallet/render-art.mjs <out folder>
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const WT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const req = createRequire(WT + '/package.json');
const { chromium } = req('playwright');
const OUT = path.resolve(process.argv[2] || '.');
// node render-art.mjs <out> [theme,theme...]: only those themes' strips and logos
const ONLY = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
fs.mkdirSync(OUT, { recursive: true });
const css = fs.readFileSync(WT + '/styles.css', 'utf8');
const chev = /--jcc-chev:(url\("data:image\/svg\+xml,[^"]+"\))/.exec(css)[1];
const f = (p) => 'file://' + WT + '/' + p;
const route = (() => {
  const X = (x) => x;
  const p = `M${X(10)} 32 C${X(30)} 32 ${X(34)} 15 ${X(58)} 17 S${X(96)} 30 ${X(122)} 26 S${X(160)} 15 ${X(188)} 20 S${X(236)} 31 ${X(262)} 24 S${X(296)} 15 ${X(309)} 17`;
  const pill = (x, y, t) => `<g><rect x="${x - 14}" y="${y - 19}" width="28" height="12" rx="6" fill="#E8628E"/><text x="${x}" y="${y - 10.4}" text-anchor="middle" fill="#fff" style="font:700 8.6px/1 'Helvetica Neue',Arial,sans-serif;letter-spacing:.3px">${t}</text><path d="M${x} ${y - 7}V${y - 3.6}" fill="none" stroke="#E8628E" stroke-width="1.2"/></g>`;
  return `<svg viewBox="0 0 320 38" style="position:absolute;right:14px;bottom:6px;width:228px;height:auto;overflow:visible"><path d="${p}" fill="none" stroke="#E8628E" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="10" cy="32" r="4" fill="none" stroke="#E8628E" stroke-width="2.2"/><circle cx="122" cy="26" r="2.6" fill="#E8628E"/><circle cx="262" cy="24" r="2.6" fill="#E8628E"/>` +
    `<circle cx="188" cy="20" r="3.4" fill="#fff" stroke="#E8628E" stroke-width="2"/><circle cx="309" cy="17" r="3.4" fill="#fff" stroke="#E8628E" stroke-width="2"/>${pill(188, 20, '3K')}${pill(309, 17, '5K')}</svg>`;
})();
// 375 x 98 points: the event ticket's strip. The fields sit over its start, so the art gathers at the end.
const STRIPS = {
  jcc: `<style>.s{background:${chev} right 22px bottom 14px/111px 30px no-repeat,linear-gradient(112deg,#031E2B 0%,#06346F 44%,#0A4F96 100%) #06346F}</style><div class="s"></div>`,
  comm: `<style>.s{background:linear-gradient(to right,#fff 0 34%,rgba(255,255,255,.84) 60%,rgba(255,255,255,0) 100%),url('${f('assets/mm-pattern.svg')}') right -16px top -12px/112px auto repeat #fff}</style><div class="s"></div>`,
  runher: `<div class="s" style="background:radial-gradient(90% 150% at 100% 100%,rgba(242,120,159,.26) 0%,rgba(242,120,159,.1) 38%,rgba(255,255,255,0) 66%) #fff">${route}</div>`,
  event: `<div class="s" style="background:linear-gradient(to right,#fff 0 40%,rgba(124,58,237,.10) 100%) #fff"></div>`,
  // The Saturday Social Ride (2026-11-13, the owner's pick C4 on the Experiences theming page; its ticket's top, styles.css
  // --art-dawn): the dawn on the Corniche at the strip's end, the pink band over the sea and the promenade lamps, fading to
  // white at the start where the fields sit (ink on white, as the other Experiences passes).
  saturday: `<style>.s{background:linear-gradient(to right,#fff 0 30%,rgba(255,255,255,.82) 46%,rgba(255,255,255,0) 68%),url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 200' preserveAspectRatio='xMidYMax slice'%3E%3Cdefs%3E%3ClinearGradient id='a' x1='0' y1='0' x2='0' y2='140' gradientUnits='userSpaceOnUse'%3E%3Cstop offset='0' stop-color='%23232D4B'/%3E%3Cstop offset='.4' stop-color='%233B4870'/%3E%3Cstop offset='.64' stop-color='%238B7C9E'/%3E%3Cstop offset='.8' stop-color='%23E2AEAF'/%3E%3Cstop offset='.91' stop-color='%23C9B3BD'/%3E%3Cstop offset='1' stop-color='%23A7B2C8'/%3E%3C/linearGradient%3E%3ClinearGradient id='b' x1='0' y1='140' x2='0' y2='180' gradientUnits='userSpaceOnUse'%3E%3Cstop offset='0' stop-color='%237E7F9E'/%3E%3Cstop offset='.3' stop-color='%234A6382'/%3E%3Cstop offset='1' stop-color='%2327405A'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='360' height='140' fill='url(%23a)'/%3E%3Crect y='140' width='360' height='40' fill='url(%23b)'/%3E%3Cpath d='M0 140.5H360' stroke='%23F3D3C9' stroke-opacity='.55' stroke-width='.8'/%3E%3Cpath d='M188 147h22M232 147h10M150 153h14M262 152h26M206 158h30M120 160h12M300 160h18M170 167h20M250 168h14' stroke='%23F1C4BA' stroke-opacity='.5' stroke-width='1.2' stroke-linecap='round'/%3E%3Cg fill='none' stroke='%23F7E6DE' stroke-linecap='round'%3E%3Cpath d='M296 140C295 122 294.5 104 296 84' stroke-width='1.7' stroke-opacity='.9'/%3E%3Cpath d='M296 84c-6 4-10 13-12 24M296 84c6 4 10 13 12 24M296 84c-3 6-5 16-5 26M296 84c3 6 5 16 5 26' stroke-width='.9' stroke-opacity='.5'/%3E%3C/g%3E%3Crect y='178' width='360' height='22' fill='%231D2740'/%3E%3Cpath d='M0 179.5H360' stroke='%233A4766' stroke-width='1.4'/%3E%3Cpath d='M20 179V157M80 179V157M140 179V157M200 179V157M260 179V157M320 179V157' stroke='%232E3A5A' stroke-width='1.6'/%3E%3Cg fill='%23F6D7A8'%3E%3Ccircle cx='20' cy='156' r='2.3'/%3E%3Ccircle cx='80' cy='156' r='2.3'/%3E%3Ccircle cx='140' cy='156' r='2.3'/%3E%3Ccircle cx='200' cy='156' r='2.3'/%3E%3Ccircle cx='260' cy='156' r='2.3'/%3E%3Ccircle cx='320' cy='156' r='2.3'/%3E%3C/g%3E%3C/svg%3E") right bottom/300px auto no-repeat #fff}</style><div class="s"></div>`,
  // the Triathlon Pool Session (2026-10-12, its ticket's look): pool blue, the water's lines across the foot
  swim: `<div class="s" style="background:url(&quot;data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='26' viewBox='0 0 80 26'%3E%3Cg fill='none' stroke-linecap='round'%3E%3Cpath d='M0 6c10 0 10-5 20-5s10 5 20 5 10-5 20-5 10 5 20 5' stroke='%2338B6E6' stroke-width='2' opacity='.55'/%3E%3Cpath d='M-10 18c10 0 10-5 20-5s10 5 20 5 10-5 20-5 10 5 20 5 10-5 20-5' stroke='%230B6FA4' stroke-width='2' opacity='.35'/%3E%3C/g%3E%3C/svg%3E&quot;) left 0 bottom 8px/80px 26px repeat-x,linear-gradient(to bottom,#fff 0 30%,rgba(56,182,230,.16) 100%) #fff"></div>`,
  // Yoga (2026-11-12, its ticket's look, "Sunset Hatha"): cream, the low sun's glow at the strip's end, the sun rising from
  // the foot with three breaths around it and the crescent moon above; the fields sit over the plain start.
  // The KAUST Triathlon (2026-11-22, its ticket's look, "Red Sea Dawn"): the sky going pale to white, the sun coming up
  // over two swells of the sea at the strip's end, SWIM · BIKE · RUN between two rules above it; the fields sit over the plain start.
  ktri: `<div class="s" style="background:linear-gradient(180deg,#E6F1FB 0%,#F5F9FD 55%,#fff 100%)"><svg viewBox="0 0 200 98" style="position:absolute;right:0;bottom:0;width:200px;height:98px"><defs><linearGradient id="ks" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F7B267"/><stop offset="1" stop-color="#E8834A"/></linearGradient></defs><circle cx="120" cy="74" r="30" fill="url(#ks)"/><g stroke="#E8834A" stroke-width="3" stroke-linecap="round"><path d="M120 24v8M84 40l6 5M156 40l-6 5"/></g></svg><svg viewBox="0 0 375 30" preserveAspectRatio="none" style="position:absolute;left:0;bottom:0;width:375px;height:30px"><path d="M0 8c12 0 12-6 25-6s13 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6V30H0z" fill="#C9DDF1"/><path d="M0 18c12 0 12-6 25-6s13 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6 13-6 25-6 12 6 25 6V30H0z" fill="#9CCFD3"/></svg><div style="position:absolute;right:14px;top:10px;display:flex;align-items:center;gap:6px;font:800 9px/1 'Helvetica Neue',Arial,sans-serif;letter-spacing:2px;color:#0F2540"><i style="width:20px;height:1.5px;background:#1565B4"></i>SWIM · BIKE · RUN<i style="width:20px;height:1.5px;background:#1565B4"></i></div></div>`,
  yoga: `<div class="s" style="background:radial-gradient(70% 160% at 100% 100%,rgba(236,150,96,.42) 0%,rgba(236,150,96,.14) 42%,rgba(255,251,245,0) 72%) #FFFBF5"><svg viewBox="0 0 160 80" style="position:absolute;right:22px;bottom:0;width:196px;height:98px"><g fill="none" stroke="rgba(180,83,47,.2)" stroke-width="1.2"><circle cx="80" cy="80" r="76"/><circle cx="80" cy="80" r="58"/><circle cx="80" cy="80" r="41"/></g><circle cx="80" cy="80" r="25" fill="#B4532F" opacity=".9"/><path d="M80 47.5V43M95.6 53.1l3.2-3.2M64.4 53.1l-3.2-3.2" stroke="#B4532F" stroke-width="2.2" stroke-linecap="round"/><path d="M128 12.6a6.4 6.4 0 1 0 0 12.8 8.2 8.2 0 0 1 0-12.8z" fill="#6E8266"/></svg></div>`,
  // The Tee Painting Workshop (2026-11-23, its ticket's look, "Paint Splash"): canvas white, a stroke of the brush and splashes of
  // the four paints (red, sunflower, teal, blue) at the strip's end; the fields sit over the plain start.
  paint: `<div class="s" style="background:#FFFDF7"><svg viewBox="0 0 160 80" style="position:absolute;right:0;bottom:0;width:196px;height:98px"><path d="M22 78c26-16 44-6 66-20s40-22 72-14" fill="none" stroke="rgba(31,42,68,.12)" stroke-width="7" stroke-linecap="round"/><circle cx="128" cy="64" r="22" fill="rgba(199,54,43,.26)"/><circle cx="90" cy="76" r="13" fill="rgba(245,183,0,.38)"/><circle cx="150" cy="24" r="10" fill="rgba(14,140,132,.28)"/><circle cx="104" cy="40" r="5" fill="rgba(47,111,222,.30)"/><circle cx="66" cy="70" r="3.5" fill="rgba(14,140,132,.28)"/><circle cx="140" cy="38" r="3" fill="rgba(245,183,0,.38)"/><circle cx="116" cy="20" r="2.5" fill="rgba(47,111,222,.30)"/></svg></div>`,
  // The Blood Donation event (2026-11-05): the word at the strip's end, on the same colours as the booking card's stripe; the
  // number sits over the plain start, and the name is below the strip, so nothing runs over the word.
  blood: `<div class="s" style="background:#0B1F16"><div style="position:absolute;inset:0 0 0 auto;width:178px;display:grid;place-items:center;background:#03FE8A;color:#0B1F16;font:800 30px/1 'Helvetica Neue',Arial,sans-serif;letter-spacing:.04em">DONOR</div></div>`,
  // Dukan's employees on the Petromin nights (2026-11-12): Dukan's greens (dukan.me) with its mark at the end, the rounded
  // D faint and the orange diamond inside it.
  dukan: `<div class="s" style="background:linear-gradient(112deg,#004F3D 0%,#1B7563 58%,#419B89 100%)"><svg viewBox="0 0 120 98" style="position:absolute;right:16px;top:0;width:120px;height:98px"><path d="M16 8h38a41 41 0 0 1 0 82H16a7 7 0 0 1-7-7V15a7 7 0 0 1 7-7z" fill="rgba(255,255,255,.14)"/><rect x="27" y="32" width="34" height="34" rx="8" transform="rotate(45 44 49)" fill="#EC2F04"/></svg></div>`,
  // The Victory Lap (2026-12-09, its ticket's look, th-vlap): white, a soft violet at the end and the chequered flag down the
  // strip's edge with the violet rule beside it; the fields sit over the plain start.
  vlap: `<div class="s" style="background:linear-gradient(to right,#fff 0 46%,rgba(91,63,214,.09) 100%) #fff"><div style="position:absolute;top:0;bottom:0;right:0;width:42px;background-color:#0d0d0d;background-image:linear-gradient(45deg,#fff 25%,transparent 25%,transparent 75%,#fff 75%),linear-gradient(45deg,#fff 25%,transparent 25%,transparent 75%,#fff 75%);background-size:14px 14px;background-position:0 0,7px 7px"></div><div style="position:absolute;top:0;bottom:0;right:42px;width:4px;background:#5b3fd6"></div></div>`,
  // The DEFE 5KM Run (2026-12-09, th-defe5k): the rose wash rising at the end, the berry route and its 5K pill.
  defe5k: `<div class="s" style="background:radial-gradient(90% 150% at 100% 100%,rgba(215,130,160,.34) 0%,rgba(215,130,160,.12) 40%,rgba(255,255,255,0) 68%) #fff"><svg viewBox="0 0 160 98" style="position:absolute;right:0;bottom:0;width:160px;height:98px"><g fill="none" stroke-linecap="round"><path d="M10 92c30-6 46-30 74-34s48 8 70-12" stroke="#A22B63" stroke-width="3"/><path d="M30 96c26-4 40-20 62-22s40 4 64-8" stroke="#D782A0" stroke-width="2" opacity=".7"/></g><rect x="118" y="16" width="34" height="17" rx="8.5" fill="#A22B63"/><text x="135" y="28.2" text-anchor="middle" fill="#fff" style="font:700 10px/1 'Helvetica Neue',Arial,sans-serif;letter-spacing:.3px">5K</text></svg></div>`,
  // The Farm House Night (2026-12-09, th-farm): the venue's cream, the evening glow and low sun, two rust hills and the farmhouse.
  farm: `<div class="s" style="background:radial-gradient(80% 150% at 100% 100%,rgba(237,176,145,.5) 0%,rgba(237,176,145,.16) 42%,rgba(251,243,234,0) 70%) #FBF3EA"><svg viewBox="0 0 180 98" style="position:absolute;right:0;bottom:0;width:180px;height:98px"><circle cx="134" cy="56" r="20" fill="rgba(201,80,42,.28)"/><path d="M0 98c30-22 60-26 92-18s58 2 88-14v32z" fill="rgba(138,63,39,.2)"/><path d="M40 98c34-14 70-16 100-8s28 0 40-4v12z" fill="rgba(138,63,39,.32)"/><path d="M92 84l15-12 15 12v14H92z" fill="#8A3F27"/><rect x="103" y="86" width="8" height="12" fill="#FBF3EA"/></svg></div>`,
  blood_visitor: `<div class="s" style="background:#fff"><div style="position:absolute;inset:0 0 0 auto;width:178px;display:grid;place-items:center;background:#0B1F16;color:#fff;font:800 30px/1 'Helvetica Neue',Arial,sans-serif;letter-spacing:.04em">VISITOR</div></div>`,
};
// The logo: at most 160 x 50 points, the mark each event card wears.
// A logo drawn here is its SVG (Dukan's mark in white, its diamond orange, to read on its green pass).
const LOGOS = { jcc: ['jcc-white.webp', 330, 166], comm: ['logo-dark.webp', 241, 256], runher: ['assets/runher-partners.webp', 653, 120],
  // the events' own marks (2026-12-09): the Victory Lap's, DEFE's and the Farm House's, as their tickets wear them
  vlap: ['assets/victory-lap-dark.webp', 640, 235], defe5k: ['assets/defe-logo.svg', 977, 660], farm: ['assets/farm-logo.jpg', 150, 150],
  // Petromin's red mark on a white chip, so it reads on the pass's red (2026-12-09: the pass carried MicroMobility's alone)
  petromin: [`<div id="l" style="display:grid;place-items:center;width:120px;height:50px;background:#fff;border-radius:8px"><img src="${f('assets/petromin-logo.png')}" style="display:block;width:104px;height:auto"></div>`, 120, 50],
  dukan: ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50"><path d="M8 3h17a22 22 0 0 1 0 44H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5z" fill="#fff"/><rect x="15" y="16" width="18" height="18" rx="4.5" transform="rotate(45 24 25)" fill="#EC2F04"/></svg>', 50, 50] };
// A theme per session (the owner's picks on the session themes page, 2026-12-10, then "change them too" of the Wallet
// passes): the strip is the kind's own drawing (styles.css --art2-<name>, built by scripts/session-themes-art.mjs) at the
// strip's end, fading into the pass's own colour at the start, where the fields sit. These take the place of the strips
// above for the same kinds. [ride key, the drawing's name, the pass's background]
// The owner's second round (2026-12-30) draws its picture on the kind's own ground, whose top colour is the pass's: those are
// marked 1, their fade ends before the figure. A donor's pass is the crimson, a visitor's the pale pink, both with the bag.
const THEMED = [['fri', 'fri', '154,52,18', 1], ['wed', 'wed', '47,77,104', 1], ['saturday', 'sat', '230,247,239', 1], ['swim', 'pool', '13,125,143'], ['workshop', 'prep', '15,63,60', 1],
  ['yoga', 'yoga', '243,233,246', 1], ['farm', 'farm', '28,20,16'], ['paint', 'paint', '255,253,247'], ['snd96', 'snd', '0,38,40'], ['runher', 'run', '255,255,255'],
  ['vlap', 'vl', '255,255,255'], ['defe5k', 'defe', '253,240,246', 1], ['ktri', 'ktri', '232,244,255', 1], ['jcc', 'jcc', '6,52,111'],
  ['event', 'evt', '248,243,255', 1], ['testride', 'trd', '63,63,70', 1], ['tyouth', 'tyouth', '0,90,44', 1], ['blood', 'blood', '160,15,51', 1], ['blood_visitor', 'blood', '255,245,246', 1]];
for (const [k, n, c, fig] of THEMED) {
  const art = new RegExp(`--art2-${n}:(url\\("data:image/svg\\+xml,[^"]+"\\))`).exec(css)[1];
  STRIPS[k] = `<style>.s{background:linear-gradient(to right,rgb(${c}) 0 30%,rgba(${c},.82) ${fig ? '38%' : '46%'},rgba(${c},0) ${fig ? '50%' : '68%'}),${art} right ${fig ? 'bottom' : 'center'}/auto 100% no-repeat rgb(${c})}</style><div class="s"></div>`;
}
const browser = await chromium.launch();
for (const scale of [1, 2, 3]) {
  const ctx = await browser.newContext({ deviceScaleFactor: scale, viewport: { width: 375, height: 98 } });
  const page = await ctx.newPage();
  for (const [k, html] of Object.entries(STRIPS)) {
    if (ONLY && !ONLY.has(k)) continue;
    fs.writeFileSync(`${OUT}/_${k}.html`, `<html><body style="margin:0"><style>.s{position:relative;width:375px;height:98px;overflow:hidden}</style>${html}</body></html>`);
    await page.goto(`file://${OUT}/_${k}.html`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);
    await page.locator('.s').screenshot({ path: `${OUT}/${k}-strip${scale > 1 ? '@' + scale + 'x' : ''}.png` });
  }
  for (const [k, [src, w, h]] of Object.entries(LOGOS)) {
    if (ONLY && !ONLY.has(k)) continue;
    const s = Math.min(160 / w, 50 / h), W = Math.round(w * s), H = Math.round(h * s);
    await page.setViewportSize({ width: W, height: H });
    // a logo drawn as HTML (Petromin's chip) is its own #l; any other is an image. Written to a file and opened from it:
    // a page set with setContent stays at about:blank, where Chromium refuses file:// images (a logo asked for alone, with
    // no strip drawn first, came out blank).
    fs.writeFileSync(`${OUT}/_logo.html`, `<html><body style="margin:0;background:transparent">${src.startsWith('<div') ? src : `<img id="l" src="${src.startsWith('<svg') ? 'data:image/svg+xml,' + encodeURIComponent(src) : f(src)}" style="display:block;width:${W}px;height:${H}px">`}</body></html>`);
    await page.goto(`file://${OUT}/_logo.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    // a complete image may still be a failed one: stop rather than write a blank logo
    if (!(await page.evaluate(() => [...document.images].every((i) => i.naturalWidth > 0)))) throw new Error(`render-art: the ${k} logo's image did not load`);
    await page.locator('#l').screenshot({ path: `${OUT}/${k}-logo${scale > 1 ? '@' + scale + 'x' : ''}.png`, omitBackground: true });
    await page.setViewportSize({ width: 375, height: 98 });
  }
  await ctx.close();
}
await browser.close();
for (const k of Object.keys(STRIPS)) fs.rmSync(`${OUT}/_${k}.html`, { force: true });
fs.rmSync(`${OUT}/_logo.html`, { force: true });
console.log('done: ' + OUT);
