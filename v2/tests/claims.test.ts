// The sentences that say what this simulator does.
//
// Most of the written content is physiology, and physiology.test.ts already checks the shock
// tables against the engine. This file covers the other kind of sentence: the ones that promise
// the learner a particular behaviour from this model — "escalate noradrenaline here and the
// cardiac output rises", "vasopressin raises the systemic pressure without raising the load the
// right ventricle is failing against". Those are the sentences a coupling change silently
// falsifies, and they are the ones a reader will act on inside the simulator.
//
// Each test below quotes the claim it is checking and where the claim is written.

import { describe, expect, it } from 'vitest';
import { measure } from './harness';
import { SCENARIOS } from '../src/engine/scenarios';
import { EVENTS, NORMAL } from '../src/engine/config';
import { advance, evaluate, noInfusions, settle } from '../src/engine/simulate';
import { DRUG_IDS, type DrugId, type PatientParams } from '../src/engine/types';
import { DRUGS } from '../src/engine/pharmacology';

function patient(id: string): PatientParams {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) throw new Error(`no scenario ${id}`);
  return s.params;
}

/** The row for a drug at a dose on a named scenario, and the row for that patient on nothing. */
function pair(id: string, drug: DrugId, dose: number) {
  const params = patient(id);
  return { off: measure(id, params, drug, 0), on: measure(id, params, drug, dose) };
}

describe('claims the scenarios make about this model', () => {
  it('cardiogenic shock: escalating noradrenaline raises cardiac output, and the wedge is the price', () => {
    // scenarios.ts, cardiogenic debrief: "Escalate norepinephrine here and the cardiac output
    // rises rather than falls … watch the wedge pressure, the lung water and the arterial
    // saturation while you do it. The flooded lung is the price."
    const { off, on } = pair('cardiogenic', 'norepinephrine', 1);
    expect(on.map).toBeGreaterThan(off.map);
    expect(on.co).toBeGreaterThan(off.co);
    expect(on.paop).toBeGreaterThan(off.paop);
  });

  it('cardiogenic shock: phenylephrine raises the pressure and lowers the flow', () => {
    // scenarios.ts, cardiogenic debrief: "Phenylephrine raises the pressure the monitor shows
    // while reducing the flow that the pressure exists to generate."
    const { off, on } = pair('cardiogenic', 'phenylephrine', 200);
    expect(on.map).toBeGreaterThan(off.map);
    expect(on.co).toBeLessThan(off.co);
    expect(on.svo2).toBeLessThan(off.svo2);
  });

  it('right ventricular failure: vasopressin raises the pressure without raising the load', () => {
    // effects.ts, pulmonaryTone note: "vasopressin raises systemic pressure in right ventricular
    // failure without raising the load the right ventricle is failing against, and
    // norepinephrine does not" — the whole reason that coupling exists.
    const vaso = pair('rvfailure', 'vasopressin', 0.03);
    expect(vaso.on.map).toBeGreaterThan(vaso.off.map + 5);
    expect(vaso.on.pvr).toBeCloseTo(vaso.off.pvr, 0);

    const ne = pair('rvfailure', 'norepinephrine', 0.1);
    expect(ne.on.map).toBeGreaterThan(ne.off.map + 5);
    expect(ne.on.pvr).toBeGreaterThan(ne.off.pvr * 1.1);
  });
});

describe('claims the constants make about this model', () => {
  it('dobutamine at 10 mcg/kg/min sits inside the published spread for cardiac index', () => {
    // effects.ts, contractility note, citing Beregovich 1975 (+73% in chronic cardiac failure)
    // and Silke 1987 (+25% in left ventricular failure after infarction).
    const healthy = {
      off: measure('healthy', NORMAL, 'dobutamine', 0),
      on: measure('healthy', NORMAL, 'dobutamine', 10),
    };
    const shock = pair('cardiogenic', 'dobutamine', 10);
    const rise = (p: { off: { ci: number }; on: { ci: number } }) => p.on.ci / p.off.ci - 1;
    expect(rise(healthy)).toBeGreaterThan(0.15);
    expect(rise(shock)).toBeGreaterThan(rise(healthy));
    expect(rise(shock)).toBeLessThan(0.9);
    // And it unloads rather than fills: Beregovich found both filling pressures falling.
    expect(shock.on.paop).toBeLessThan(shock.off.paop);
    expect(shock.on.cvp).toBeLessThan(shock.off.cvp);
  });

  it('noradrenaline never reaches the ectopy threshold, and adrenaline does', () => {
    // config.ts, ectopyIndex note: "Dobutamine at the upper end of its range and adrenaline at a
    // moderate dose both reach it; noradrenaline at any dose in this model does not, which is the
    // comparison it exists to make."
    const params = patient('septic');
    const risk = (drug: DrugId, dose: number) => {
      const inf = noInfusions();
      inf[drug] = { on: true, dose };
      return evaluate(params, advance(params, settle(params).state, inf, 15 * 60)).arrhythmiaRisk;
    };
    expect(risk('norepinephrine', 2)).toBeLessThan(EVENTS.ectopyIndex.value);
    expect(risk('epinephrine', 0.1)).toBeGreaterThan(EVENTS.ectopyIndex.value);
    expect(risk('dobutamine', 20)).toBeGreaterThan(EVENTS.ectopyIndex.value);
  });
});

describe('the claims made in the drug reference', () => {
  // content/drugs.ts, noradrenaline, "the heart": "The heart rate that results is the sum of the
  // two, and in practice it usually falls a little or stays flat, rather than rising."
  it('noradrenaline does not speed a healthy heart up', () => {
    // In the drug's own unit: 0.05 mcg/kg/min is the usual starting dose, 0.2 a busy one. The
    // claim is about the clinical range, and the model only turns the rate upwards well above it,
    // where β₁ chronotropy finally outruns what the baroreflex can take back.
    const off = measure('normal', NORMAL, 'norepinephrine', 0);
    for (const dose of [0.05, 0.1, 0.2]) {
      const on = measure('normal', NORMAL, 'norepinephrine', dose);
      expect(on.map, `${dose} mcg/kg/min`).toBeGreaterThan(off.map);
      expect(on.hr, `${dose} mcg/kg/min: the reference says the rate falls a little or stays flat`).toBeLessThanOrEqual(off.hr);
    }
  });

  // content/drugs.ts, noradrenaline, "the lungs": "the proportional rise in pulmonary vascular
  // resistance here is the larger of the two." The sentence used to say the opposite; the version
  // 2 coupling, recalibrated against Currigan 2014, had made that false.
  it('noradrenaline raises the pulmonary resistance by proportionally more than the systemic', () => {
    const off = measure('normal', NORMAL, 'norepinephrine', 0);
    const on = measure('normal', NORMAL, 'norepinephrine', 0.1);
    const svrRise = (on.svr - off.svr) / off.svr;
    const pvrRise = (on.pvr - off.pvr) / off.pvr;
    expect(svrRise).toBeGreaterThan(0);
    expect(pvrRise).toBeGreaterThan(svrRise);
  });

  // content/drugs.ts, noradrenaline, "the vessels": "Constricting those vessels converts unstressed
  // to stressed volume, raises mean systemic filling pressure, and so raises venous return and
  // preload — without a drop of fluid being given."
  it('noradrenaline raises the filling pressure and the preload with it, on the same blood volume', () => {
    const before = settle(NORMAL);
    const inf = noInfusions();
    inf.norepinephrine = { on: true, dose: 0.1 };
    const after = evaluate(NORMAL, advance(NORMAL, before.state, inf, 15 * 60));
    expect(after.haemo.pmsf).toBeGreaterThan(before.frame.haemo.pmsf);
    expect(after.haemo.lvEdv).toBeGreaterThan(before.frame.haemo.lvEdv);
  });

  // content/drugs.ts, vasopressin, "limitations": "It does nothing for cardiac output; in a patient
  // whose problem is flow it is the wrong drug."
  it('vasopressin does not buy cardiac output in cardiogenic shock', () => {
    const { off, on } = pair('cardiogenic', 'vasopressin', 0.03);
    expect(on.map).toBeGreaterThan(off.map);
    expect(on.co, 'the reference says it does nothing for flow').toBeLessThanOrEqual(off.co);
  });
});

describe('the lungs, drug by drug', () => {
  // content/drugs.ts, dobutamine, "the lungs": "the measured pulmonary vascular resistance does
  // not fall — it rises slightly". The page used to call it a pulmonary vasodilator, which this
  // model has never been.
  it('dobutamine is not a pulmonary vasodilator here, in health or in right ventricular failure', () => {
    for (const [name, params] of [['normal', NORMAL] as const, ['rvfailure', patient('rvfailure')] as const]) {
      const off = measure(name, params, 'dobutamine', 0);
      const on = measure(name, params, 'dobutamine', 10);
      expect(on.co, `${name}: it is still an inotrope`).toBeGreaterThan(off.co);
      expect(on.pvr, `${name}: the page says the pulmonary resistance does not fall`).toBeGreaterThanOrEqual(off.pvr);
    }
  });

  // content/drugs.ts, milrinone, "the lungs": "Milrinone is a relatively strong pulmonary
  // vasodilator ... It lowers right ventricular afterload at the same time as it raises right
  // ventricular contractility."
  it('milrinone unloads the right ventricle where dobutamine does not', () => {
    const params = patient('rvfailure');
    const off = measure('rvfailure', params, 'milrinone', 0);
    const on = measure('rvfailure', params, 'milrinone', 0.5);
    expect(on.pvr).toBeLessThan(off.pvr);
    expect(on.co).toBeGreaterThan(off.co);
  });

  // content/drugs.ts, adrenaline, "the heart": "of the six drugs here it is the strongest
  // chronotrope"; and "the vessels": low dose can lower resistance, higher doses raise it.
  it('adrenaline is the strongest chronotrope of the six', () => {
    const rates = DRUG_IDS.map((id) => ({ id, hr: measure('normal', NORMAL, id, DRUGS[id].doseRange.max).hr }));
    const fastest = rates.reduce((a, b) => (b.hr > a.hr ? b : a));
    expect(fastest.id, JSON.stringify(rates)).toBe('epinephrine');
  });

  it('adrenaline lowers the resistance before it raises it', () => {
    const off = measure('normal', NORMAL, 'epinephrine', 0);
    const low = measure('normal', NORMAL, 'epinephrine', 0.03);
    const high = measure('normal', NORMAL, 'epinephrine', 1);
    expect(low.svr, 'low dose: beta-2 wins').toBeLessThan(off.svr);
    expect(low.co, 'and flow rises while the pressure barely moves').toBeGreaterThan(off.co);
    expect(high.svr, 'high dose: alpha-1 wins').toBeGreaterThan(off.svr);
  });
});

describe('what pure alpha-1 does', () => {
  // content/drugs.ts, phenylephrine, "the heart": "Reflex bradycardia is therefore more pronounced
  // than with norepinephrine." Compared at the pressure each drug produces, not at a dose, since
  // the two are not in the same units and the reflex answers to the pressure.
  it('phenylephrine slows the heart more than noradrenaline does for the same pressure', () => {
    const off = measure('normal', NORMAL, 'phenylephrine', 0);
    for (const [phenyl, noradrenaline] of [
      [30, 0.05],
      [60, 0.1],
      [200, 0.2],
    ] as const) {
      const p = measure('normal', NORMAL, 'phenylephrine', phenyl);
      const n = measure('normal', NORMAL, 'norepinephrine', noradrenaline);
      expect(Math.abs(p.map - n.map), `the pair ${phenyl}/${noradrenaline} is not matched on pressure`).toBeLessThan(6);
      expect(p.hr, `at MAP about ${p.map}`).toBeLessThan(n.hr);
      expect(p.hr).toBeLessThan(off.hr);
    }
  });

  // content/drugs.ts, phenylephrine, "the vessels": "Venoconstriction raises mean systemic filling
  // pressure and venous return. In a preload-responsive patient this can raise cardiac output."
  it('phenylephrine can raise the output of a preload-responsive patient', () => {
    const params = patient('haemorrhage');
    const off = measure('haemorrhage', params, 'phenylephrine', 0);
    const on = measure('haemorrhage', params, 'phenylephrine', 30);
    expect(on.sv, 'the stroke volume is the preload gain').toBeGreaterThan(off.sv);
    expect(on.co).toBeGreaterThan(off.co);
    expect(on.cvp).toBeGreaterThan(off.cvp);
  });
});
