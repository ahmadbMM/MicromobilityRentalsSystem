// The small copies of the bike pictures the riders step shows (assets/bikes/<type>-s.webp, 320 x 200, WebP).
// Run after a picture in assets/bikes/ changes: node scripts/bike-thumbs.mjs (needs cwebp: brew install webp), then build.
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../assets/bikes/', import.meta.url));
let sum = 0;
for (const f of ['hybrid', 'road', 'mountain', 'kids', 'road-carbon']) {
  execFileSync('cwebp', ['-quiet', '-resize', '320', '200', '-q', '72', '-m', '6', `${dir}${f}.webp`, '-o', `${dir}${f}-s.webp`]);
  sum += statSync(`${dir}${f}-s.webp`).size;
}
console.log(`bike-thumbs: 5 pictures, ${(sum / 1000).toFixed(1)} KB`);
