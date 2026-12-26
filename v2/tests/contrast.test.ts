// Contrast, measured from the stylesheet rather than argued about.
//
// Apple's Human Interface Guidelines ask for 4.5:1 up to 17 pt and 3:1 at 18 pt or bold. Version 1
// failed both themes on its smallest text (--ink-faint at 3.35:1 in light) and failed every drug
// colour used as text in the light theme, dobutamine worst at 2.71:1. This test reads the custom
// properties out of app.css and fails the build if any of them regress.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, '../src/app.css'), 'utf8');

function themeBlock(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  expect(start, selector).toBeGreaterThan(-1);
  const block = css.slice(start, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)) out[m[1]] = m[2];
  return out;
}

function channel(c: number): number {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => channel(Number.parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** What a colour-mix wash of `fraction` over `behind` actually resolves to. */
function mix(fg: string, behind: string, fraction: number): string {
  const part = (hex: string, i: number) => Number.parseInt(hex.slice(i, i + 2), 16);
  const byte = (n: number) => Math.round(n).toString(16).padStart(2, '0');
  return `#${[1, 3, 5].map((i) => byte(part(fg, i) * fraction + part(behind, i) * (1 - fraction))).join('')}`;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const THEMES = [":root[data-theme='light'] {", ":root[data-theme='dark'] {"];

/** Text colours that must clear 4.5:1, and the background they are drawn on. */
const TEXT_ON_CARD = [
  '--ink',
  '--ink-soft',
  '--ink-faint',
  '--accent',
  '--good',
  '--warn',
  '--bad',
  '--dr-ne-text',
  '--dr-epi-text',
  '--dr-dob-text',
  '--dr-mil-text',
  '--dr-vaso-text',
  '--dr-phe-text',
];

describe('colour contrast', () => {
  for (const selector of THEMES) {
    describe(selector.replace(' {', ''), () => {
      const vars = themeBlock(selector);

      for (const name of TEXT_ON_CARD) {
        it(`${name} clears 4.5:1 on a raised card`, () => {
          const colour = vars[name];
          expect(colour, `${name} is missing from ${selector}`).toBeTruthy();
          const ratio = contrast(colour, vars['--bg-raised']);
          expect(Number(ratio.toFixed(2)), `${name} ${colour} on ${vars['--bg-raised']}`).toBeGreaterThanOrEqual(4.5);
        });
      }

      it('body text clears 4.5:1 on the page background', () => {
        expect(contrast(vars['--ink'], vars['--bg'])).toBeGreaterThanOrEqual(4.5);
      });

      // This test used to check text against the raised card only, on the assumption that all text
      // sits on one. It does not: the footer and every page heading sit directly on --bg, which is
      // darker, and --ink-faint was running at 4.25:1 there while passing at 4.61:1 on a card. An
      // axe-core sweep of the built pages found it; the stylesheet alone could not, because the
      // test was not asking. Both backgrounds are now checked.
      for (const name of TEXT_ON_CARD) {
        it(`${name} clears 4.5:1 on the page background too`, () => {
          const colour = vars[name];
          expect(colour, `${name} is missing from ${selector}`).toBeTruthy();
          const ratio = contrast(colour, vars['--bg']);
          expect(Number(ratio.toFixed(2)), `${name} ${colour} on ${vars['--bg']}`).toBeGreaterThanOrEqual(4.5);
        });
      }

      // Pills draw their own background: a 12% wash of their own colour over whatever is behind.
      // The text has to clear the bar against that wash, on a card and on the page. These tokens
      // exist because the chart stroke colours were being used here and are not text colours.
      for (const name of ['--trace-co-text', '--trace-sv-text']) {
        it(`${name} clears 4.5:1 on its own pill`, () => {
          const colour = vars[name];
          expect(colour, `${name} is missing from ${selector}`).toBeTruthy();
          for (const behind of [vars['--bg'], vars['--bg-raised']]) {
            const wash = mix(colour, behind, 0.12);
            const ratio = contrast(colour, wash);
            expect(Number(ratio.toFixed(2)), `${name} ${colour} on its wash over ${behind}`).toBeGreaterThanOrEqual(4.5);
          }
        });
      }

      it('chart strokes clear 3:1 on a raised card', () => {
        // Strokes and fills are not text, so the non-text bar applies.
        for (const name of ['--dr-ne', '--dr-epi', '--dr-dob', '--dr-mil', '--dr-vaso', '--dr-phe']) {
          expect(contrast(vars[name], vars['--bg-raised']), `${name} ${vars[name]}`).toBeGreaterThanOrEqual(3);
        }
      });
    });
  }

  it('has no type below the floor, and sizes come from the scale', () => {
    // The scale lives in :root as --fs-*; everything else refers to it. Both are checked: no token
    // below the floor, and no stray literal size outside the scale that would quietly reintroduce
    // one. 0.8rem on a 16px base is 12.8px; Apple puts the minimum custom type at 11 pt.
    const tokens = [...css.matchAll(/--fs-[a-z]+:\s*([0-9.]+)rem/g)].map((m) => Number(m[1]));
    expect(tokens.length, 'the type scale should be defined in :root').toBeGreaterThanOrEqual(5);
    expect(tokens.filter((v) => v < 0.8)).toEqual([]);

    const literals = [...css.matchAll(/font-size:\s*([0-9.]+)rem/g)].map((m) => Number(m[1]));
    expect(literals, 'font sizes should refer to the scale, not be written out').toEqual([]);
  });

  it('defines a visible focus ring', () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:/);
  });
});
