// Pump arithmetic. The requirement that matters most: the patient responds to the delivered dose,
// so making the same drug up at a different concentration and adjusting the rate to keep the dose
// must change nothing at all.

import { describe, expect, it } from 'vitest';
import { DRUGS, doseToRate, formatDose, norepinephrineEquivalent, rateToDose } from '../src/engine/pharmacology';
import { advance, noInfusions, renalScaling, settle } from '../src/engine/simulate';
import { METAB, NORMAL } from '../src/engine/config';
import { DRUG_IDS } from '../src/engine/types';

describe('dose, rate and concentration', () => {
  it('converts rate to dose and back for every drug and concentration', () => {
    for (const id of DRUG_IDS) {
      const drug = DRUGS[id];
      for (const c of drug.concentrations) {
        for (const rate of [0.5, 3, 17.5, 60]) {
          const dose = rateToDose(drug, rate, c.perMl, 80);
          expect(doseToRate(drug, dose, c.perMl, 80)).toBeCloseTo(rate, 9);
        }
      }
    }
  });

  it('halving the concentration doubles the rate needed for the same dose', () => {
    const drug = DRUGS.norepinephrine;
    const rateAt16 = doseToRate(drug, 0.1, 16, 80);
    const rateAt8 = doseToRate(drug, 0.1, 8, 80);
    expect(rateAt8).toBeCloseTo(rateAt16 * 2, 9);
  });

  it('doubling the rate at a fixed concentration doubles the dose', () => {
    const drug = DRUGS.norepinephrine;
    expect(rateToDose(drug, 10, 16, 80)).toBeCloseTo(rateToDose(drug, 5, 16, 80) * 2, 9);
  });

  it('weight-based doses scale with weight, and the fixed-rate drugs do not', () => {
    const ne = DRUGS.norepinephrine;
    expect(rateToDose(ne, 10, 16, 100)).toBeCloseTo(rateToDose(ne, 10, 16, 50) / 2, 9);
    const phe = DRUGS.phenylephrine;
    expect(rateToDose(phe, 10, 100, 100)).toBeCloseTo(rateToDose(phe, 10, 100, 50), 9);
    const vaso = DRUGS.vasopressin;
    expect(rateToDose(vaso, 1.2, 1, 100)).toBeCloseTo(rateToDose(vaso, 1.2, 1, 50), 9);
  });

  it('a 4 mg in 250 mL bag of norepinephrine at 15 mL/h delivers the dose the arithmetic says', () => {
    // 4 mg / 250 mL = 16 mcg/mL. 15 mL/h × 16 mcg/mL = 240 mcg/h = 4 mcg/min = 0.05 mcg/kg/min at 80 kg.
    expect(rateToDose(DRUGS.norepinephrine, 15, 16, 80)).toBeCloseTo(0.05, 12);
  });

  it('vasopressin at 0.03 units/min comes out of a 1 unit/mL bag at 1.8 mL/h', () => {
    expect(doseToRate(DRUGS.vasopressin, 0.03, 1, 80)).toBeCloseTo(1.8, 12);
  });

  it('the simulated patient cannot tell which concentration was used', () => {
    // Four bags of norepinephrine, four rates, one delivered dose. The haemodynamics must be
    // identical to the last decimal place the model carries.
    const results = DRUGS.norepinephrine.concentrations.map((c) => {
      const rate = doseToRate(DRUGS.norepinephrine, 0.12, c.perMl, NORMAL.weightKg);
      const dose = rateToDose(DRUGS.norepinephrine, rate, c.perMl, NORMAL.weightKg);
      const inf = noInfusions();
      inf.norepinephrine = { on: true, dose };
      return settle(NORMAL, inf, 20).frame.haemo;
    });
    for (const h of results.slice(1)) {
      expect(h.map).toBeCloseTo(results[0].map, 10);
      expect(h.cardiacOutput).toBeCloseTo(results[0].cardiacOutput, 10);
      expect(h.svr).toBeCloseTo(results[0].svr, 10);
      expect(h.heartRate).toBeCloseTo(results[0].heartRate, 10);
    }
  });

  it('but the same rate from a different bag does change the patient', () => {
    const run = (perMl: number) => {
      const dose = rateToDose(DRUGS.norepinephrine, 15, perMl, NORMAL.weightKg);
      const inf = noInfusions();
      inf.norepinephrine = { on: true, dose };
      return settle(NORMAL, inf, 20).frame.haemo;
    };
    const weak = run(16);
    const strong = run(64);
    expect(strong.map).toBeGreaterThan(weak.map + 3);
    expect(strong.svr).toBeGreaterThan(weak.svr);
  });

  it('formats doses with the precision each unit deserves', () => {
    expect(formatDose(DRUGS.norepinephrine, 0.05)).toBe('0.050');
    expect(formatDose(DRUGS.phenylephrine, 42.4)).toBe('42');
    expect(formatDose(DRUGS.vasopressin, 0.03)).toBe('0.030');
    expect(formatDose(DRUGS.dobutamine, 5)).toBe('5.00');
  });

  it('every drug has concentrations in its own unit and a usable default', () => {
    for (const id of DRUG_IDS) {
      const drug = DRUGS[id];
      expect(drug.concentrations.length).toBeGreaterThan(1);
      for (const c of drug.concentrations) expect(c.perMl).toBeGreaterThan(0);
      const rate = doseToRate(drug, drug.doseRange.typicalStart, drug.concentrations[0].perMl, 80);
      // A starting dose should not need an absurd pump rate out of the default bag.
      expect(rate).toBeGreaterThan(0.05);
      expect(rate).toBeLessThan(120);
      expect(drug.concentrationUnit).toBe(drug.doseUnit === 'units/min' ? 'units/mL' : 'mcg/mL');
    }
  });
});

describe('norepinephrine-equivalent dose', () => {
  const zero = () => {
    const d = {} as Record<(typeof DRUG_IDS)[number], number>;
    for (const id of DRUG_IDS) d[id] = 0;
    return d;
  };

  it('is zero with nothing running', () => {
    expect(norepinephrineEquivalent(zero(), 80)).toBe(0);
  });

  it('counts norepinephrine at face value and adds the others', () => {
    const d = zero();
    d.norepinephrine = 0.1;
    expect(norepinephrineEquivalent(d, 80)).toBeCloseTo(0.1, 12);
    d.vasopressin = 0.04;
    expect(norepinephrineEquivalent(d, 80)).toBeCloseTo(0.2, 12);
    d.phenylephrine = 80; // 1 mcg/kg/min at 80 kg, counted at a tenth
    expect(norepinephrineEquivalent(d, 80)).toBeCloseTo(0.3, 12);
  });

  it('ignores the inodilators, which are not vasopressors', () => {
    const d = zero();
    d.dobutamine = 10;
    d.milrinone = 0.5;
    expect(norepinephrineEquivalent(d, 80)).toBe(0);
  });
});

// A constant infusion into a one-compartment model reaches a steady state of rate × tau ÷ volume.
// Lengthening the time constant for poor renal clearance therefore has to raise the plateau as
// well as slow the approach to it. The model used to do only the second: at true steady state a
// creatinine clearance of 20 and of 100 gave the same effect to four figures, so a learner could
// run milrinone into renal failure and watch it take longer to arrive and longer to leave, but
// never see it reach a level it would not have reached in a working kidney. That is the half of
// the problem that matters at the bedside.
describe('renal clearance and the plateau a drug reaches', () => {
  // The scaling itself is arithmetic and costs nothing to check, so the plateau it implies is
  // checked directly rather than by running the circulation for the days it would take milrinone to
  // settle in a failing kidney.
  it('scales the plateau and the time constant by the same factor', () => {
    expect(renalScaling(DRUGS.milrinone, METAB.referenceCreatinineClearance.value)).toBeCloseTo(1, 10);
    expect(renalScaling(DRUGS.milrinone, 20), 'a quarter of the clearance').toBeGreaterThan(3);
    expect(renalScaling(DRUGS.milrinone, 50)).toBeGreaterThan(renalScaling(DRUGS.milrinone, 100));
  });

  it('leaves a drug the kidney does not clear alone at any clearance', () => {
    for (const id of ['norepinephrine', 'epinephrine', 'dobutamine'] as const) {
      expect(DRUGS[id].pk.renalFraction, id).toBe(0);
      expect(renalScaling(DRUGS[id], 10), id).toBeCloseTo(1, 10);
    }
  });

  // And that the engine carries it into the drug on board, not only into the clock. The plasma
  // compartment is read rather than the receptor, because the receptor curve saturates and would
  // flatten the very difference being checked.
  it('the engine carries it into the drug on board, not just into the clock', () => {
    const plasmaAfter = (creatinineClearance: number, hours: number) => {
      const p = { ...NORMAL, creatinineClearance };
      const infusions = noInfusions();
      infusions.milrinone = { on: true, dose: 0.5 };
      return advance(p, settle(p).state, infusions, 60 * 60 * hours).plasma.milrinone;
    };
    const normal = plasmaAfter(100, 6);
    const impaired = plasmaAfter(20, 6);
    expect(normal, 'a working kidney is near the dose it was set').toBeCloseTo(0.5, 1);
    expect(impaired, 'and a failing one is well past it').toBeGreaterThan(normal * 1.5);
    expect(plasmaAfter(100, 12) - normal, 'the working one has levelled off').toBeLessThan(0.05);
    expect(plasmaAfter(20, 12) - impaired, 'and the failing one has not').toBeGreaterThan(0.2);
  });

  it('a normal kidney is left exactly as it was, so no case here moves', () => {
    const p = { ...NORMAL };
    expect(p.creatinineClearance).toBe(METAB.referenceCreatinineClearance.value);
    for (const id of DRUG_IDS) expect(renalScaling(DRUGS[id], p.creatinineClearance), id).toBeCloseTo(1, 12);
  });
});
