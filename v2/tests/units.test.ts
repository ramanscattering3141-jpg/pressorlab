// The dose-unit preference is a presentation change. It must not move a simulated number.

import { describe, expect, it } from 'vitest';
import { DRUGS } from '../src/engine/pharmacology';
import { NORMAL } from '../src/engine/config';
import { noInfusions, settle } from '../src/engine/simulate';
import { DRUG_IDS } from '../src/engine/types';
import { doseReadout, readoutToDose, type DoseUnitPreference } from '../src/ui/units';

const PREFS: DoseUnitPreference[] = ['per-min', 'per-kg-min'];

describe('dose units', () => {
  it('round-trips a dose entered in either unit, exactly', () => {
    for (const id of DRUG_IDS) {
      const drug = DRUGS[id];
      const dose = drug.doseRange.typicalStart;
      for (const pref of PREFS) {
        const shown = doseReadout(drug, dose, NORMAL.weightKg, pref);
        const back = readoutToDose(drug, shown.primary.value, NORMAL.weightKg, pref);
        expect(back, `${id} in ${pref}`).toBeCloseTo(dose, 12);
      }
    }
  });

  it('shows the other unit as well, for the weight-based drugs', () => {
    const ne = DRUGS.norepinephrine;
    const shown = doseReadout(ne, 0.1, 80, 'per-min');
    expect(shown.primary.unit).toBe('mcg/min');
    expect(shown.primary.value).toBeCloseTo(8, 10);
    expect(shown.secondary?.unit).toBe('mcg/kg/min');
    expect(shown.secondary?.value).toBeCloseTo(0.1, 10);
  });

  it('leaves vasopressin and phenylephrine alone in both modes', () => {
    for (const id of ['vasopressin', 'phenylephrine'] as const) {
      for (const pref of PREFS) {
        const shown = doseReadout(DRUGS[id], 0.03, 80, pref);
        expect(shown.primary.unit).toBe(DRUGS[id].doseUnit);
        expect(shown.secondary).toBeNull();
      }
    }
  });

  it('changes nothing the engine computes', () => {
    // The preference is not an input to the engine at all; this asserts the shape of that claim by
    // checking that a dose expressed either way settles to the identical haemodynamics.
    for (const id of DRUG_IDS) {
      const drug = DRUGS[id];
      const dose = drug.doseRange.typicalStart;
      const results = PREFS.map((pref) => {
        const shown = doseReadout(drug, dose, NORMAL.weightKg, pref);
        const back = readoutToDose(drug, shown.primary.value, NORMAL.weightKg, pref);
        const inf = noInfusions();
        inf[id] = { on: true, dose: back };
        return settle(NORMAL, inf, 20).frame.haemo;
      });
      expect(JSON.stringify(results[0]), id).toBe(JSON.stringify(results[1]));
    }
  });
});
