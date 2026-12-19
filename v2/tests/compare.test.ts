// The comparison page edits inputs and shows outputs. These assert the seam between the two.

import { describe, expect, it } from 'vitest';
import { GROUPS } from '../src/ui/PhysioPanel';
import { NORMAL } from '../src/engine/config';
import { noInfusions, settle } from '../src/engine/simulate';
import type { PatientParams } from '../src/engine/types';

const CONTROLS = GROUPS.flatMap((g) => g.controls);

describe('editable comparison inputs', () => {
  it('offers an editor for every parameter the patient has', () => {
    const edited = new Set(CONTROLS.map((c) => c.key));
    for (const key of Object.keys(NORMAL) as Array<keyof PatientParams>) {
      expect(edited.has(key), `${key} has no editor`).toBe(true);
    }
  });

  it('gives every editor limits that contain the healthy adult', () => {
    for (const c of CONTROLS) {
      const v = NORMAL[c.key] as number;
      expect(c.min, c.key).toBeLessThanOrEqual(v);
      expect(c.max, c.key).toBeGreaterThanOrEqual(v);
      expect(c.step, c.key).toBeGreaterThan(0);
    }
  });

  it('changes the comparison when a patient parameter is edited', () => {
    const inf = noInfusions();
    inf.dobutamine = { on: true, dose: 5 };
    const healthy = settle(NORMAL, inf, 25).frame.haemo;
    // The same drug at the same dose, in a ventricle with half the contractility.
    const weak = settle({ ...NORMAL, lvContractility: NORMAL.lvContractility * 0.5 }, inf, 25).frame.haemo;
    expect(weak.cardiacOutput).toBeLessThan(healthy.cardiacOutput);
    expect(weak.wedge).toBeGreaterThan(healthy.wedge);
  });

  it('leaves the comparison alone when nothing is edited', () => {
    const inf = noInfusions();
    inf.norepinephrine = { on: true, dose: 0.1 };
    const a = settle(NORMAL, inf, 25).frame.haemo;
    const b = settle({ ...NORMAL }, inf, 25).frame.haemo;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
