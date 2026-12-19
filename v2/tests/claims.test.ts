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
import type { DrugId, PatientParams } from '../src/engine/types';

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
