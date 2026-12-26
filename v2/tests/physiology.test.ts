// The primer's tables are checked against the engine, not against the author.
//
// Every direction the shock-pattern table claims is run through the simulator on that scenario's
// own parameters and compared with a healthy adult. If the model disagrees with the table, this
// fails, and the table is wrong.

import { describe, expect, it } from 'vitest';
import { CIRC, NORMAL } from '../src/engine/config';
import { noInfusions, settle } from '../src/engine/simulate';
import { arterialCompliance } from '../src/engine/circulation';
import { scenarioById } from '../src/engine/scenarios';
import { DRUGS } from '../src/engine/pharmacology';
import { REFS } from '../src/content/refs';
import {
  EQUATION_ROWS,
  RECEPTOR_ROWS,
  SHOCK_NOT_MODELLED,
  SHOCK_PATTERNS,
  VARIABLE_ROWS,
  type Dir,
} from '../src/content/physiology';
import { RECEPTORS } from '../src/engine/types';

const healthy = settle(NORMAL).frame.haemo;

/** How much a variable must move before the table is allowed to call it a change. */
const TOLERANCE: Record<string, number> = {
  cardiacOutput: 0.4, // L/min
  svr: 120, // dyn·s·cm⁻⁵
  cvp: 1.5, // mmHg
  wedge: 1.5, // mmHg
  svo2: 0.03, // fraction
  lactate: 0.4, // mmol/L
};

function direction(actual: number, baseline: number, key: string): Dir {
  const delta = actual - baseline;
  const tol = TOLERANCE[key];
  if (Math.abs(delta) < tol) return 'same';
  return delta > 0 ? 'up' : 'down';
}

describe('shock pattern table agrees with the engine', () => {
  for (const pattern of SHOCK_PATTERNS) {
    describe(pattern.label, () => {
      const scenario = scenarioById.get(pattern.scenarioId);

      it('names a scenario that exists', () => {
        expect(scenario, pattern.scenarioId).toBeTruthy();
      });

      const haemo = settle(scenario!.params).frame.haemo;

      for (const [key, claimed] of Object.entries(pattern.claims) as Array<[keyof typeof TOLERANCE, Dir]>) {
        it(`${key} is ${claimed} in the model`, () => {
          const actual = direction(haemo[key as 'cvp'], healthy[key as 'cvp'], key);
          expect(
            actual,
            `${pattern.label}: the table says ${key} is ${claimed}, the model gives ${haemo[key as 'cvp'].toFixed(2)} against a healthy ${healthy[key as 'cvp'].toFixed(2)}`,
          ).toBe(claimed);
        });
      }

      it('is a shock state: the model produces a MAP or a perfusion problem', () => {
        expect(haemo.map < 70 || haemo.svo2 < 0.6 || haemo.lactate > 2).toBe(true);
      });
    });
  }
});

describe('primer tables are complete', () => {
  it('covers every receptor the engine models, and nothing it does not', () => {
    expect(RECEPTOR_ROWS.map((r) => r.key).sort()).toEqual([...RECEPTORS].sort());
  });

  it('every receptor row can name at least one drug from the engine', () => {
    for (const row of RECEPTOR_ROWS) {
      const drugs = Object.values(DRUGS).filter((d) => (d.receptors[row.key]?.emax ?? 0) !== 0);
      expect(drugs.length, row.name).toBeGreaterThan(0);
    }
  });

  it('cites only references that exist', () => {
    const keys = [...RECEPTOR_ROWS.flatMap((r) => r.refs), ...SHOCK_PATTERNS.flatMap((p) => p.refs)];
    for (const k of keys) expect(REFS[k], k).toBeTruthy();
  });

  it('describes every variable the monitor shows', () => {
    const symbols = VARIABLE_ROWS.map((v) => v.symbol);
    for (const s of ['MAP', 'CO', 'SV', 'SVR', 'CVP', 'PAOP', 'SvO₂', 'Lactate']) {
      expect(symbols, s).toContain(s);
    }
  });

  it('states what it does not model', () => {
    expect(SHOCK_NOT_MODELLED.length).toBeGreaterThan(0);
    expect(SHOCK_NOT_MODELLED.join(' ')).toMatch(/[Oo]bstructive/);
  });

  it('gives every equation a reading and a caveat', () => {
    for (const e of EQUATION_ROWS) {
      expect(e.reads.length, e.formula).toBeGreaterThan(10);
      expect(e.note.length, e.formula).toBeGreaterThan(10);
    }
  });

  it('uses British spelling', () => {
    const text = JSON.stringify([RECEPTOR_ROWS, VARIABLE_ROWS, EQUATION_ROWS, SHOCK_PATTERNS, SHOCK_NOT_MODELLED]);
    for (const bad of ['hemodynamic', 'hemorrhag', 'anemi', 'ischemi', 'vasodilation ']) {
      expect(text.toLowerCase()).not.toContain(bad);
    }
  });
});

// The identity that two numbers used to have to honour by agreement.
//
// Arterial compliance is split into a share that ignores vasoconstrictor tone and a share that
// scales with it. Those were 0.55 and 0.45 written side by side in circulation.ts, and nothing
// made them sum to one. The sum is what makes a patient at normal tone see exactly the reference
// compliance that config.ts documents and the sources sheet publishes; break it and every
// patient's pulse pressure moves, quietly, with no test failing and the documented reference still
// reading the same. The variable share is now derived from the fixed one, so the identity holds by
// construction, and this pins it anyway.
describe('arterial compliance at normal tone is the compliance the sheet claims', () => {
  it('equals the documented reference exactly at a tone of 1', () => {
    expect(arterialCompliance(1)).toBeCloseTo(CIRC.arterialComplianceRef.value, 10);
  });

  it('falls as the tree is constricted and rises as it dilates', () => {
    expect(arterialCompliance(2)).toBeLessThan(arterialCompliance(1));
    expect(arterialCompliance(0.5)).toBeGreaterThan(arterialCompliance(1));
    expect(arterialCompliance(3)).toBeLessThan(arterialCompliance(2));
  });

  it('stays positive and finite at every tone a control can reach', () => {
    for (const tone of [0.1, 0.4, 1, 2.5, 6, 20]) {
      const c = arterialCompliance(tone);
      expect(c, `tone ${tone}`).toBeGreaterThan(0);
      expect(Number.isFinite(c), `tone ${tone}`).toBe(true);
    }
  });

  it('widens the pulse pressure for the same stroke volume when tone rises', () => {
    // The consequence a learner sees, rather than the coefficient. Hold the ventricle, volume and
    // rate still so the only thing moving is the tree the blood is ejected into.
    const held = { ...NORMAL, baroreflexGain: 0 };
    const at = (arterialTone: number) => {
      const { frame } = settle({ ...held, arterialTone }, noInfusions(), 12);
      const h = frame.haemo;
      return (h.systolic - h.diastolic) / h.strokeVolume;
    };
    expect(at(2)).toBeGreaterThan(at(1));
  });
});
