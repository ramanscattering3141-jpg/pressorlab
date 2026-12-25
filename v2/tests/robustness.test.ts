// The physiology laboratory lets a learner drag every slider to its stop, including several at
// once. The circulation is solved by bisection on right atrial pressure, so a combination that
// leaves the venous return and cardiac function curves without an intersection inside the bracket
// would come back as NaN, or as a pressure no body has. Nothing on screen would say so: the monitor
// would simply print it. These tests walk the whole control surface and insist the solver always
// lands somewhere physical.

import { describe, expect, it } from 'vitest';
import { NORMAL, noInfusions, settle } from '../src/engine/simulate';
import { GROUPS } from '../src/ui/PhysioPanel';
import { DRUGS } from '../src/engine/pharmacology';
import { DRUG_IDS } from '../src/engine/types';
import type { Haemodynamics } from '../src/engine/types';

/** Every number the solver produces has to be a number. */
function expectFinite(h: Haemodynamics, where: string) {
  for (const [key, value] of Object.entries(h)) {
    if (typeof value !== 'number') continue;
    expect(Number.isFinite(value), `${where}: ${key} is ${value}`).toBe(true);
  }
}

/**
 * Generous bounds. These are not clinical ranges — a learner is allowed to build a patient who
 * would not survive. They are the bounds beyond which the number is arithmetic, not physiology.
 */
function expectPhysical(h: Haemodynamics, where: string) {
  const bounds: Array<[keyof Haemodynamics, number, number]> = [
    ['map', 0, 400],
    ['systolic', 0, 500],
    ['diastolic', 0, 400],
    ['cardiacOutput', 0, 40],
    ['strokeVolume', 0, 400],
    ['svr', 0, 20000],
    ['pvr', 0, 5000],
    ['cvp', -10, 60],
    ['wedge', -10, 80],
    ['pmsf', 0, 100],
    ['heartRate', 0, 300],
    ['lactate', 0, 40],
    ['svo2', 0, 1],
    ['do2', 0, 5000],
  ];
  for (const [key, min, max] of bounds) {
    const v = h[key] as number;
    expect(v, `${where}: ${String(key)} = ${v}`).toBeGreaterThanOrEqual(min);
    expect(v, `${where}: ${String(key)} = ${v}`).toBeLessThanOrEqual(max);
  }
  expect(h.systolic, `${where}: systolic above diastolic`).toBeGreaterThanOrEqual(h.diastolic);
}

describe('the solver holds at every stop of every slider', () => {
  for (const group of GROUPS) {
    for (const control of group.controls) {
      for (const value of [control.min, control.max]) {
        it(`${control.key} at ${value}`, () => {
          const where = `${control.key}=${value}`;
          const h = settle({ ...NORMAL, [control.key]: value } as never).frame.haemo;
          expectFinite(h, where);
          expectPhysical(h, where);
        });
      }
    }
  }

  // Every slider at one end at once: not a patient, but two clicks of "reset" away from one.
  for (const end of ['min', 'max'] as const) {
    it(`every slider at its ${end}`, () => {
      const patch: Record<string, number> = {};
      for (const group of GROUPS) for (const c of group.controls) patch[c.key] = c[end];
      const h = settle({ ...NORMAL, ...patch } as never).frame.haemo;
      expectFinite(h, `all-${end}`);
      expectPhysical(h, `all-${end}`);
    });
  }
});

describe('and at the top of every dose range, on top of that', () => {
  for (const id of DRUG_IDS) {
    it(`${id} at its ceiling on an extreme patient`, () => {
      const patch: Record<string, number> = {};
      for (const group of GROUPS) for (const c of group.controls) patch[c.key] = c.min;
      const infusions = noInfusions();
      infusions[id] = { on: true, dose: DRUGS[id].doseRange.max };
      const h = settle({ ...NORMAL, ...patch } as never, infusions).frame.haemo;
      expectFinite(h, `${id} at ceiling`);
      expectPhysical(h, `${id} at ceiling`);
    });
  }
});
