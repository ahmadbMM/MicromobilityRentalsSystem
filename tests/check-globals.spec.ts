import { expect, test } from '@playwright/test';

test('the lint of the shipped code names an undefined helper, a double key and dead code, and nothing else', async () => {
  test.skip(test.info().project.name !== 'chromium', 'no browser in it');
  const { findings, topLevelNames } = await import('../scripts/check-globals.mjs' as string) as {
    findings(code: string, known?: string[]): { line: number; rule: string; message: string }[]; topLevelNames(code: string): string[];
  };
  expect(topLevelNames('var a=1,{b,c:[d]}={};let e;function f(){var no;}class G{}')).toEqual(['a', 'b', 'd', 'e', 'f', 'G']);
  const code = '/* global _gone */\nfunction _a(){ _gone(); return document.title; }\nconst M={x:1,\nx:2};\nfunction _b(){ return typeof _maybe; _a(); }\n_page();';
  expect(findings(code, ['_page']).map((f) => `${f.line} ${f.rule}`)).toEqual(['2 no-undef', '4 no-dupe-keys', '5 no-unreachable']);
});
