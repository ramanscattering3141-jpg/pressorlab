// The right ventricle's own consequences: a dilated annulus leaks, and the leak has a cost.

import { describe, expect, it } from 'vitest';
import { CIRC, NORMAL } from '../src/engine/config';
import { tricuspidRegurgitation } from '../src/engine/circulation';
import { noInfusions, settle } from '../src/engine/simulate';
import { scenarioById } from '../src/engine/scenarios';

describe('functional tricuspid regurgitation', () => {
  it('is shut until the ventricle dilates, and then opens gradually', () => {
    expect(tricuspidRegurgitation(CIRC.tricuspidDilationVolume.value)).toBe(0);
    expect(tricuspidRegurgitation(CIRC.tricuspidDilationVolume.value - 40)).toBe(0);
    const mild = tricuspidRegurgitation(CIRC.tricuspidDilationVolume.value + 20);
    const worse = tricuspidRegurgitation(CIRC.tricuspidDilationVolume.value + 80);
    expect(mild).toBeGreaterThan(0);
    expect(worse).toBeGreaterThan(mild);
    expect(worse).toBeLessThan(CIRC.tricuspidMaxRegurgitation.value);
  });

  it('is shut in a normal circulation and in every patient who is not loading the right ventricle', () => {
    expect(settle(NORMAL).frame.haemo.tricuspidRegurgitation).toBe(0);
    for (const id of ['septic', 'cardiogenic', 'haemorrhage'] as const) {
      const s = settle(scenarioById.get(id)!.params, noInfusions(), 15);
      expect(s.frame.haemo.tricuspidRegurgitation, id).toBe(0);
    }
  });

  it('opens when a vasoconstrictor loads a failing right ventricle, and costs forward flow', () => {
    const p = scenarioById.get('rvfailure')!.params;
    const before = settle(p, noInfusions(), 15);
    const inf = noInfusions();
    inf.phenylephrine = { on: true, dose: 300 };
    const after = settle(p, inf, 15);
    expect(after.frame.haemo.tricuspidRegurgitation).toBeGreaterThan(before.frame.haemo.tricuspidRegurgitation);
    expect(after.frame.haemo.map).toBeGreaterThan(before.frame.haemo.map);
    // The pressure rose, and the forward output and the mixed venous saturation paid for it.
    expect(after.frame.haemo.cardiacOutput).toBeLessThan(before.frame.haemo.cardiacOutput);
    expect(after.frame.haemo.cvp).toBeGreaterThan(before.frame.haemo.cvp);
    expect(after.frame.haemo.svo2).toBeLessThan(before.frame.haemo.svo2);
  });
});
