// A claim that a document does not say something is a claim about every page of it, and it cannot
// be checked the way a citation can. Two of them had crept into the content: "the 2026 Surviving
// Sepsis Campaign guidelines make no recommendation about phenylephrine at all — it is not
// mentioned in the adult guideline", on the drug page and again in the septic debrief. What is
// defensible is the narrower statement that no recommendation supports the drug, and that is what
// both now say.
//
// This test keeps the pattern out. It is deliberately crude: if a sentence says a named guideline
// does not mention or makes no recommendation about something, it has to be rewritten as a claim
// about what the guideline does recommend.

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = resolve(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

const FORBIDDEN: Array<{ label: string; re: RegExp }> = [
  { label: 'says a guideline does not mention something', re: /\b(?:is|are) not mentioned\b/i },
  { label: 'says a guideline makes no recommendation "at all"', re: /no recommendation[^.]*\bat all\b/i },
  { label: 'says a document is silent on something', re: /\b(?:guidelines?|monograph)[^.]{0,60}\b(?:says? nothing|is silent)\b/i },
];

describe('claims about what a document does not say', () => {
  const roots = ['src/content', 'src/engine', 'src/pages'].map((d) => resolve(__dirname, '..', d));
  const files = roots.flatMap(filesUnder).filter((f) => /\.tsx?$/.test(f));

  it('are not made anywhere in the content', () => {
    const offending: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const line of text.split('\n')) {
        // Comments are notes to whoever maintains this, not claims made to a reader.
        if (/^\s*(?:\/\/|\*|\/\*)/.test(line)) continue;
        for (const { label, re } of FORBIDDEN) {
          if (re.test(line)) offending.push(`${file.split('/').slice(-2).join('/')}: ${label}\n    ${line.trim()}`);
        }
      }
    }
    expect(offending, offending.join('\n')).toEqual([]);
  });
});
