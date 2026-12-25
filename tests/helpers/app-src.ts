import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(__dirname, '../..');
/** The app's source as the build reads it: app.src.html with every `<!--include:path-->` file (src/js/) in its place. A spec that
 *  looks for code reads this, so it finds a staff section wherever it is kept (appSource in scripts/split-staff.mjs is the same text). */
export const appSrc = (): string => readFileSync(resolve(ROOT, 'app.src.html'), 'utf8').replace(/<!--\s*include:\s*(\S+?)\s*-->(\n?)/g, (_, f: string, nl: string) => {
  const body = readFileSync(resolve(ROOT, f), 'utf8').replace(/^[ \t]*\/\/[ \t]*@ts-check[ \t]*$/m, '');
  return nl && !body.endsWith('\n') ? body + nl : body;
});
