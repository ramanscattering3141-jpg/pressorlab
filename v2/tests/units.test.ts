// The dose-unit preference is a presentation change. It must not move a simulated number.

import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DRUGS } from '../src/engine/pharmacology';
import { NORMAL } from '../src/engine/config';
import { noInfusions, settle } from '../src/engine/simulate';
import { DRUG_IDS } from '../src/engine/types';
import {
  doseReadout,
  readoutToDose,
  SLIDER_STEPS,
  sliderDose,
  sliderExponent,
  sliderPosition,
  toDisplayDose,
  type DoseUnitPreference,
} from '../src/ui/units';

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

  it('leaves phenylephrine in mcg/min in both modes', () => {
    for (const pref of PREFS) {
      const shown = doseReadout(DRUGS.phenylephrine, 0.03, 80, pref);
      expect(shown.primary.unit).toBe('mcg/min');
      expect(shown.secondary).toBeNull();
    }
  });

  it('shows vasopressin in units/h, with units/min underneath, in both modes', () => {
    for (const pref of PREFS) {
      const shown = doseReadout(DRUGS.vasopressin, 0.03, 80, pref);
      expect(shown.primary.unit).toBe('units/h');
      expect(shown.primary.value).toBeCloseTo(1.8, 10);
      expect(shown.secondary?.unit).toBe('units/min');
      expect(shown.secondary?.value).toBeCloseTo(0.03, 10);
      expect(readoutToDose(DRUGS.vasopressin, 2.4, 80, pref)).toBeCloseTo(0.04, 12);
    }
  });

  it('caps vasopressin at 2.4 units/h and says where that came from', () => {
    const v = DRUGS.vasopressin;
    expect(v.doseRange.max * 60).toBeCloseTo(2.4, 10);
    expect(toDisplayDose(v, v.doseRange.step, 80, 'per-min')).toBe(0.1);
    expect(v.doseRange.rangeNote ?? '').toMatch(/clinical author/);
  });

  it('a slider or a typed box in the shown unit round-trips for every drug', () => {
    for (const id of DRUG_IDS) {
      const drug = DRUGS[id];
      for (const pref of PREFS) {
        const shown = toDisplayDose(drug, drug.doseRange.max, NORMAL.weightKg, pref);
        const back = readoutToDose(drug, shown, NORMAL.weightKg, pref);
        expect(back, `${id} ceiling in ${pref}`).toBeCloseTo(drug.doseRange.max, 6);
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

describe('the dose slider track', () => {
  const shown = (drug: (typeof DRUGS)[keyof typeof DRUGS]) => {
    const ceiling = toDisplayDose(drug, drug.doseRange.max, 80, 'per-min');
    const step = toDisplayDose(drug, drug.doseRange.step, 80, 'per-min');
    const typical = toDisplayDose(drug, drug.doseRange.typicalStart, 80, 'per-min');
    return { ceiling, step, typical, taper: sliderExponent(typical, ceiling) };
  };

  it('round-trips every reachable dose, for every drug', () => {
    for (const drug of Object.values(DRUGS)) {
      const { ceiling, step, taper } = shown(drug);
      for (let position = 0; position <= SLIDER_STEPS; position += 7) {
        const dose = sliderDose(position, ceiling, step, taper);
        expect(dose).toBeGreaterThanOrEqual(0);
        expect(dose).toBeLessThanOrEqual(ceiling + 1e-9);
        // Putting the thumb back where the dose says it goes must give the same dose again.
        expect(sliderDose(sliderPosition(dose, ceiling, taper), ceiling, step, taper)).toBeCloseTo(dose, 6);
      }
      // Both ends are reachable from the ends of the track.
      expect(sliderDose(0, ceiling, step, taper)).toBe(0);
      expect(sliderDose(SLIDER_STEPS, ceiling, step, taper)).toBeCloseTo(ceiling, 6);
    }
  });

  it('puts every drug’s usual starting dose about a third of the way along', () => {
    for (const drug of Object.values(DRUGS)) {
      const { ceiling, typical, taper } = shown(drug);
      const at = sliderPosition(typical, ceiling, taper) / SLIDER_STEPS;
      // Vasopressin's whole range is in clinical use, so its taper hits the linear clamp and its
      // usual dose sits at three quarters. Every other drug lands on the target.
      if (taper >= 1) expect(at, drug.short).toBeGreaterThan(0.5);
      else expect(at, drug.short).toBeCloseTo(0.35, 1);
    }
  });

  it('rescues noradrenaline’s working range from the first eighth of the slider', () => {
    // Its ceiling is 160 mcg/min on an 80 kg patient and nearly every dose a learner sets is
    // under 20. On a linear track that was an eighth of the slider.
    const { ceiling, taper } = shown(DRUGS.norepinephrine);
    expect(ceiling).toBe(160);
    expect(sliderPosition(20, ceiling, taper) / SLIDER_STEPS).toBeGreaterThan(0.5);
    expect(sliderPosition(4, ceiling, taper) / SLIDER_STEPS).toBeGreaterThan(0.3);
  });

  it('leaves a drug that uses its whole range alone', () => {
    const { ceiling, step, taper } = shown(DRUGS.vasopressin);
    expect(taper).toBe(1);
    // Linear: half the travel is half the dose.
    expect(sliderDose(SLIDER_STEPS / 2, ceiling, step, taper)).toBeCloseTo(ceiling / 2, 6);
  });
});

describe('nothing on screen speaks the engine’s dose unit', () => {
  // The engine holds noradrenaline in mcg/kg/min and vasopressin in units/min. The interface
  // shows mcg/min and units/h. Three separate controls were found printing the engine's number
  // or the engine's unit straight to the page — the prediction box, which made 4 mean 320, the
  // reference drawer, which printed "0.05" with no unit at all, and the dose–receptor chart's
  // axis. Every one of them is a silent factor-of-eighty error in front of a learner, so the
  // rule is checked here rather than remembered.
  const files = readdirSync(resolve(__dirname, '../src/ui'))
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => ({ f, text: readFileSync(resolve(__dirname, '../src/ui', f), 'utf8') }));

  it('finds some files to check', () => {
    expect(files.length).toBeGreaterThan(8);
  });

  it('never renders drug.doseUnit', () => {
    for (const { f, text } of files) {
      // Comments may discuss it; JSX may not render it.
      const rendered = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      expect(rendered.includes('{drug.doseUnit}') || rendered.includes('{d.doseUnit}'), f).toBe(false);
    }
  });

  it('never calls formatDose, which formats the engine’s number', () => {
    for (const { f, text } of files) {
      const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      expect(/\bformatDose\s*\(/.test(code), f).toBe(false);
    }
  });
});

// The mcg/min preference reflects a charting convention that covers the adrenergic vasopressors
// and not the inotropes. units.ts states the rule; these hold the display to it.
describe('the per-minute preference reaches only the drugs it describes', () => {
  const weight = 80;

  it('follows the preference for noradrenaline and adrenaline', () => {
    for (const id of ['norepinephrine', 'epinephrine'] as const) {
      const drug = DRUGS[id];
      expect(DRUGS[id].chartedPerMinute, `${id} is charted both ways`).toBe(true);
      expect(doseReadout(drug, 0.1, weight, 'per-min').primary.unit).toBe('mcg/min');
      expect(doseReadout(drug, 0.1, weight, 'per-kg-min').primary.unit).toBe('mcg/kg/min');
    }
  });

  it('leads with mcg/kg/min for the inotropes whatever the preference says', () => {
    for (const id of ['dobutamine', 'milrinone'] as const) {
      const drug = DRUGS[id];
      expect(DRUGS[id].chartedPerMinute, `${id} is not charted per minute anywhere`).toBeUndefined();
      for (const pref of ['per-min', 'per-kg-min'] as const) {
        const r = doseReadout(drug, 2.5, weight, pref);
        expect(r.primary.unit, `${id} under ${pref}`).toBe('mcg/kg/min');
        expect(r.primary.value).toBeCloseTo(2.5, 6);
        expect(r.secondary?.unit, 'with the pump arithmetic alongside').toBe('mcg/min');
      }
    }
  });

  it('reads a typed inotrope dose as per kilogram under either preference', () => {
    for (const pref of ['per-min', 'per-kg-min'] as const) {
      expect(readoutToDose(DRUGS.dobutamine, 5, weight, pref)).toBeCloseTo(5, 6);
      expect(readoutToDose(DRUGS.milrinone, 0.375, weight, pref)).toBeCloseTo(0.375, 6);
    }
    // And still converts for the two that do follow it.
    expect(readoutToDose(DRUGS.norepinephrine, 8, weight, 'per-min')).toBeCloseTo(0.1, 6);
  });
});
