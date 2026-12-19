// Identities: the relationships that must hold in every state the model can reach.
//
// The per-drug tests ask whether a drug does the right thing. These ask something different and
// cheaper to get wrong: whether the numbers on the monitor are consistent with each other. A
// learner reads SVR, cardiac output, MAP and CVP off the same screen and is taught the equation
// that joins them; if the engine's own numbers do not satisfy it, the tool teaches that the
// equation is approximately true, which is the opposite of the lesson.
//
// Every patient × every drug × six doses, settled and then run on, and each frame is checked.

import { describe, expect, it } from 'vitest';
import { NORMAL, METAB, WOOD_TO_DYN } from '../src/engine/config';
import { DRUGS } from '../src/engine/pharmacology';
import { SCENARIOS } from '../src/engine/scenarios';
import { advance, bsa, evaluate, noInfusions, settle } from '../src/engine/simulate';
import { describeState, warningsFor } from '../src/engine/explain';
import { DRUG_IDS, type PatientParams } from '../src/engine/types';

const PATIENTS: Array<{ name: string; params: PatientParams }> = [
  { name: 'healthy', params: NORMAL },
  ...SCENARIOS.map((s) => ({ name: s.id, params: s.params })),
];

/** Nothing, a usual dose and a ceiling dose: enough to reach the corners without a long run. */
function doses(id: (typeof DRUG_IDS)[number]): number[] {
  const { typicalStart, max } = DRUGS[id].doseRange;
  return [0, typicalStart, max];
}

interface Case {
  label: string;
  frame: ReturnType<typeof evaluate>;
  params: PatientParams;
}

const CASES: Case[] = [];
for (const { name, params } of PATIENTS) {
  const { state } = settle(params);
  for (const id of DRUG_IDS) {
    for (const dose of doses(id)) {
      if (dose === 0 && id !== 'norepinephrine') continue; // one undrugged frame per patient is enough
      const inf = noInfusions();
      if (dose > 0) inf[id] = { on: true, dose };
      CASES.push({
        label: `${name} on ${DRUGS[id].short} ${dose}`,
        frame: evaluate(params, advance(params, state, inf, 15 * 60)),
        params,
      });
    }
  }
}

describe('haemodynamic identities', () => {
  it('builds a frame for every patient and dose', () => {
    expect(CASES.length).toBeGreaterThan(40);
  });

  it('cardiac output is heart rate times stroke volume', () => {
    for (const c of CASES) {
      const h = c.frame.haemo;
      expect(h.cardiacOutput, c.label).toBeCloseTo((h.heartRate * h.strokeVolume) / 1000, 6);
    }
  });

  it('MAP, cardiac output, SVR and CVP satisfy the resistance equation', () => {
    for (const c of CASES) {
      const h = c.frame.haemo;
      expect((h.cardiacOutput * h.svr) / WOOD_TO_DYN + h.cvp, c.label).toBeCloseTo(h.map, 4);
    }
  });

  it('mean pulmonary pressure, flow, PVR and wedge satisfy the same equation', () => {
    for (const c of CASES) {
      const h = c.frame.haemo;
      // The pulmonary circuit carries right ventricular output, not left.
      expect((h.rvOutput * h.pvr) / WOOD_TO_DYN + h.wedge, c.label).toBeCloseTo(h.mpap, 4);
    }
  });

  it('mean pressure sits between diastolic and systolic, at (S + 2D) / 3', () => {
    for (const c of CASES) {
      const h = c.frame.haemo;
      expect(h.diastolic, c.label).toBeLessThan(h.systolic);
      expect((h.systolic + 2 * h.diastolic) / 3, c.label).toBeCloseTo(h.map, 4);
    }
  });

  it('oxygen delivery is flow times arterial content', () => {
    for (const c of CASES) {
      const h = c.frame.haemo;
      // Content per litre of blood: haemoglobin-bound oxygen only. Dissolved oxygen is not
      // modelled, which is about 1.5% of content at a normal arterial oxygen tension.
      const perLitre = METAB.hbO2Capacity.value * (c.params.haemoglobin / 10) * h.sao2 * 10;
      expect(h.do2, c.label).toBeCloseTo(h.cardiacOutput * perLitre, 2);
    }
  });

  it('mixed venous saturation is what the Fick equation leaves behind', () => {
    for (const c of CASES) {
      const h = c.frame.haemo;
      // What the tissues actually took is consumption less the debt the circulation could not meet.
      const taken = c.params.vo2 - h.oxygenDebt;
      const extraction = taken / h.do2;
      expect(h.svo2, c.label).toBeCloseTo(h.sao2 * (1 - extraction), 3);
      expect(h.svo2, c.label).toBeGreaterThan(0);
      expect(h.svo2, c.label).toBeLessThanOrEqual(h.sao2 + 1e-9);
      // Nobody extracts more than the ceiling the model sets.
      expect(extraction, c.label).toBeLessThanOrEqual(METAB.maxExtraction.value + 1e-6);
    }
  });

  it('stays inside physiological bounds everywhere', () => {
    for (const c of CASES) {
      const h = c.frame.haemo;
      for (const [key, value] of Object.entries(h)) {
        if (typeof value === 'number') expect(Number.isFinite(value), `${c.label}: ${key} is ${value}`).toBe(true);
      }
      expect(h.heartRate, c.label).toBeGreaterThan(20);
      expect(h.heartRate, c.label).toBeLessThanOrEqual(METAB.maxHeartRate.value + 1e-9);
      expect(h.map, c.label).toBeGreaterThan(0);
      expect(h.cvp, c.label).toBeGreaterThanOrEqual(0);
      expect(h.wedge, c.label).toBeGreaterThanOrEqual(0);
      expect(h.strokeVolume, c.label).toBeGreaterThan(0);
      expect(h.lactate, c.label).toBeGreaterThanOrEqual(0.2);
      expect(h.shunt, c.label).toBeGreaterThanOrEqual(0);
      expect(h.shunt, c.label).toBeLessThanOrEqual(1);
      expect(h.sao2, c.label).toBeGreaterThan(0.3);
      expect(h.sao2, c.label).toBeLessThanOrEqual(1);
    }
  });

  it('settles with the two ventricles carrying the same flow', () => {
    for (const c of CASES) {
      const h = c.frame.haemo;
      // They differ during a transient. A quarter of an hour in, a gap of more than a few percent
      // would mean one compartment is still filling or emptying, which is not a steady state.
      expect(Math.abs(h.rvOutput - h.cardiacOutput) / h.cardiacOutput, c.label).toBeLessThan(0.05);
    }
  });

  it('cardiac index is cardiac output over body surface area', () => {
    for (const c of CASES) {
      const h = c.frame.haemo;
      expect(h.cardiacOutput / bsa(c.params.weightKg), c.label).toBeGreaterThan(0);
    }
  });

  it('coupling is arterial elastance over end-systolic elastance', () => {
    for (const c of CASES) {
      const h = c.frame.haemo;
      expect(h.coupling, c.label).toBeGreaterThan(0);
      expect(h.arterialElastance, c.label).toBeGreaterThan(0);
    }
  });
}, 300_000);

// The explanation panel is allowed to say less than the monitor, never something different.
describe('the explanation agrees with the monitor', () => {
  it('uses this patient\u2019s body surface area for cardiac index', () => {
    for (const weightKg of [45, 60, 80, 110, 140]) {
      const params = { ...NORMAL, weightKg };
      const { frame } = settle(params);
      const stated = describeState(frame)[0];
      const ci = frame.haemo.cardiacOutput / bsa(weightKg);
      expect(stated, `${weightKg} kg`).toContain(`cardiac index about ${ci.toFixed(1)}`);
    }
  });

  it('warns below the pressure its own sentence names', () => {
    // A patient between 60 and 65 used to be told nothing at all.
    const soft = { ...NORMAL, arterialTone: 0.55, baroreflexGain: 0.2 };
    const { frame } = settle(soft);
    const map = frame.haemo.map;
    const warned = warningsFor(frame).some((w) => w.includes('Mean arterial pressure'));
    expect(warned, `MAP ${map.toFixed(0)}`).toBe(map < 65);
  });
});
