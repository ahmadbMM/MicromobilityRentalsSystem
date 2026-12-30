// Draws assets/share/<slug>.jpg and <slug>-ar.jpg: the picture WhatsApp and the like show for a session's link (the user,
// 2026-12-31: "the newly created headlines i want them to appear automatically whenever their session link is typed or
// pasted in a whatsapp message"). They are the headline pictures of Announcements, drawn by the same code (_annPicDraw,
// src/js/staff/announce.js) at 1200 x 630, the shape a link's preview shows whole. Built here and kept as plain files:
// nothing is drawn when a link is shared. The slugs and names are functions/_middleware.js's LINKS.
//   npm run build:html && node scripts/share-pictures.mjs      (after a change to a kind's name, colour or drawing)
// Then raise PIC_V in functions/_middleware.js, and copy the files to the main website's apps/web/public/share/headline.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';
import { LINKS } from '../functions/_middleware.js';

const PORT = Number(process.env.PW_PORT || 4391), at = `http://127.0.0.1:${PORT}/`;
const src = await readFile('src/js/staff/announce.js', 'utf8');
const code = src.slice(src.indexOf('const ANN_PIC_W='), src.indexOf('// The preview fills in after the pop-up is drawn'));
const srv = spawn(process.execPath, ['scripts/serve.mjs', String(PORT)], { stdio: 'ignore' });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route((u) => u.origin !== new URL(at).origin, (r) => r.abort());
  for (let i = 0; ; i++) { try { await page.goto(at, { waitUntil: 'load' }); break; } catch (e) { if (i > 40) throw e; await new Promise((ok) => setTimeout(ok, 250)); } }
  await page.waitForFunction('typeof _isRtl==="function"&&document.fonts.status==="loaded"');
  await mkdir('assets/share', { recursive: true });
  const list = LINKS.flatMap(([slug, , kind, en, ar]) => [['en', en, ''], ['ar', ar, '-ar']].map(([L, head, end]) => ({ file: slug + end, L, head, kind: kind.replace(/_[mf]$/, '') })));
  const out = await page.evaluate(`(async()=>{${code};const out=[];for(const o of ${JSON.stringify(list)}){
    if(!_annSkin(o.kind).url)throw new Error('no drawing: '+o.kind);
    const c=await _annPicDraw(o.head,o.kind,o.L,1200,630);out.push([o.file,c.toDataURL('image/jpeg',.88).split(',')[1]]);}return out;})()`);
  let kb = 0;
  for (const [file, b64] of out) { const b = Buffer.from(b64, 'base64'); kb += b.length / 1024; await writeFile(`assets/share/${file}.jpg`, b); }
  console.log(`share pictures: ${out.length} files, ${Math.round(kb)} KB`);
} finally { await browser.close(); srv.kill(); }
