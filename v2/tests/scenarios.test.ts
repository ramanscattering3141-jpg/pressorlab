// Scenario prose must not state a vital sign that the model does not produce.
//
// This is the failure the audit of version 1 called the worst: the haemorrhage brief said "heart
// rate 128... narrow pulse pressure" while the settled model gave 104 and a pulse pressure of 15.
// A learner who reads the prose and then reads the monitor is being taught that the two can
// disagree. The rule in version 2 is that prose carries examination findings and the model carries
// numbers, and this test enforces it.

import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../src/engine/scenarios';
import { DRUGS } from '../src/engine/pharmacology';
import { DRUG_IDS } from '../src/engine/types';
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

// A scenario carries a patient and nothing else: there is no machinery for starting a case with an
// infusion already running, so every pump reads zero on the Manage screen. A chart line saying a
// drug is running would contradict the screen beside it, and would make a learner who matched the
// stated dose add a second dose's worth of effect to a patient tuned without any.
describe('no case claims a drug is already running', () => {
  const names = [...DRUG_IDS.map((id) => DRUGS[id].name), ...DRUG_IDS.map((id) => DRUGS[id].altName)]
    .filter((n): n is string => Boolean(n))
    .map((n) => n.toLowerCase());

  for (const scenario of SCENARIOS) {
    it(scenario.title, () => {
      for (const line of [...scenario.presentation, ...scenario.bedside]) {
        const lower = line.toLowerCase();
        for (const drug of names) {
          if (!lower.includes(drug)) continue;
          // Naming a drug is fine; saying the patient is on it is not, unless the sentence also
          // says the simulator is not running it.
          const claimsRunning = /\b(is on|running at|infusion of|started on|receiving)\b/.test(lower);
          const disowned = /simulator|model is not|pumps at zero/.test(lower);
          expect(claimsRunning && !disowned, `"${line}"`).toBe(false);
        }
      }
    });
  }
});
