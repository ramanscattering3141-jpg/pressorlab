// Scenario prose must not state a vital sign that the model does not produce.
//
// This is the failure the audit of version 1 called the worst: the haemorrhage brief said "heart
// rate 128... narrow pulse pressure" while the settled model gave 104 and a pulse pressure of 15.
// A learner who reads the prose and then reads the monitor is being taught that the two can
// disagree. The rule in version 2 is that prose carries examination findings and the model carries
// numbers, and this test enforces it.

import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../src/engine/scenarios';
import { settle } from '../src/engine/simulate';

/** Patterns that would be a claim about a vital sign if they appeared in scenario prose. */
const VITAL_CLAIMS: Array<{ label: string; re: RegExp }> = [
  { label: 'heart rate', re: /\bheart rate\s+\d/i },
  { label: 'blood pressure', re: /\b\d{2,3}\s*\/\s*\d{2,3}\b/ },
  { label: 'mean arterial pressure', re: /\b(?:MAP|mean arterial pressure)\s+(?:of\s+)?\d/i },
  { label: 'cardiac output or index', re: /\bcardiac (?:output|index)\s+(?:of\s+)?\d/i },
  { label: 'mixed venous saturation', re: /\b(?:mixed venous saturation|SvO₂)\s+(?:of\s+)?\d/i },
  { label: 'central venous pressure', re: /\b(?:CVP|central venous pressure)\s+(?:of\s+)?\d/i },
  { label: 'wedge pressure', re: /\b(?:wedge|PAOP)\s+(?:pressure\s+)?(?:of\s+)?\d/i },
  { label: 'lactate', re: /\blactate\s+(?:of\s+)?\d/i },
  { label: 'systemic vascular resistance', re: /\bSVR\s+(?:of\s+)?\d/i },
];

describe('scenario prose', () => {
  for (const scenario of SCENARIOS) {
    describe(scenario.title, () => {
      const prose = [...scenario.presentation, ...scenario.bedside];

      for (const { label, re } of VITAL_CLAIMS) {
        it(`states no ${label}`, () => {
          const offending = prose.filter((line) => re.test(line));
          expect(
            offending,
            `Scenario prose must leave the numbers to the model. Move this to an examination finding: ${offending.join(' | ')}`,
          ).toEqual([]);
        });
      }

      it('settles into the state its story describes', () => {
        const h = settle(scenario.params).frame.haemo;
        expect(Number.isFinite(h.map)).toBe(true);
        // Every case is a shock state: it must show a pressure problem, a flow problem or a
        // perfusion problem, or the story and the parameters have come apart.
        expect(h.map < 72 || h.svo2 < 0.6 || h.lactate > 2).toBe(true);
      });
    });
  }
});
