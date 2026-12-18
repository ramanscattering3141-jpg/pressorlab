import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allRows, render } from './harness';

const FIXTURE = resolve(import.meta.dirname, 'fixtures/dose-response.txt');

describe('dose-response regression table', () => {
  it('matches the committed fixture', () => {
    const current = render(allRows());
    if (process.env.UPDATE_FIXTURE) {
      writeFileSync(FIXTURE, current);
      return;
    }
    const committed = readFileSync(FIXTURE, 'utf8');
    if (current === committed) return;
    // Show the first differing rows rather than the whole table.
    const a = committed.split('\n');
    const b = current.split('\n');
    const diffs: string[] = [];
    for (let i = 0; i < Math.max(a.length, b.length) && diffs.length < 40; i++) {
      if (a[i] !== b[i]) diffs.push(`- ${a[i] ?? ''}\n+ ${b[i] ?? ''}`);
    }
    expect.fail(
      `The model moved. Read every changed row before updating the fixture.\n` +
        `Regenerate with: UPDATE_FIXTURE=1 npx vitest run v2/tests/regression\n\n${diffs.join('\n')}`,
    );
  });
});
