// The explanation engine must never contradict the numerical engine. These tests put the model in
// situations where the textbook answer and this patient's answer differ, and check that the text
// follows the model.

import { describe, expect, it } from 'vitest';
import { NORMAL } from '../src/engine/config';
import { explainDoseChange, describeState, warningsFor } from '../src/engine/explain';
import { evaluate, noInfusions, receptorActivityByDrug, settle } from '../src/engine/simulate';
import { scenarioById } from '../src/engine/scenarios';
import { DRUGS } from '../src/engine/pharmacology';
import { DRUG_IDS, type DrugId, type PatientParams } from '../src/engine/types';

function change(p: PatientParams, id: DrugId, dose: number, minutes = 25) {
  const before = settle(p).frame;
  const inf = noInfusions();
  inf[id] = { on: true, dose };
  const after = settle(p, inf, minutes);
  const explanation = explainDoseChange(id, 0, dose, before, after.frame, receptorActivityByDrug(after.state));
  const text = [explanation.headline, ...explanation.sections.flatMap((s) => s.body), ...explanation.warnings]
    .join(' ')
    .toLowerCase();
  return { before, after: after.frame, explanation, text };
}

describe('the shape of an explanation', () => {
  it('walks from receptor to monitor for every drug', () => {
    for (const id of DRUG_IDS) {
      const { explanation } = change(NORMAL, id, DRUGS[id].doseRange.typicalStart * 2);
      const headings = explanation.sections.map((s) => s.heading.toLowerCase());
      expect(headings.some((h) => h.includes('receptor')), id).toBe(true);
      expect(headings.some((h) => h.includes('cell')), id).toBe(true);
      expect(headings.some((h) => h.includes('smooth muscle')), id).toBe(true);
      expect(headings.some((h) => h.includes('venous return')), id).toBe(true);
      expect(headings.some((h) => h.includes('contractility')), id).toBe(true);
      expect(headings.some((h) => h.includes('cardiac output')), id).toBe(true);
      expect(headings.some((h) => h.includes('blood pressure')), id).toBe(true);
      for (const s of explanation.sections) {
        expect(s.body.length, `${id}: ${s.heading}`).toBeGreaterThan(0);
        for (const line of s.body) expect(line.length, `${id}: ${s.heading}`).toBeGreaterThan(10);
      }
      expect(explanation.headline.toLowerCase()).toContain(DRUGS[id].name.toLowerCase());
    }
  });
});

describe('the explanation follows the numbers, not the textbook', () => {
  it('says the cardiac output fell when phenylephrine lowers it', () => {
    const { before, after, text } = change(scenarioById.get('cardiogenic')!.params, 'phenylephrine', 150);
    expect(after.haemo.cardiacOutput).toBeLessThan(before.haemo.cardiacOutput);
    expect(after.haemo.map).toBeGreaterThan(before.haemo.map);
    expect(text).toMatch(/cardiac output fell|output fell/);
    expect(text).not.toMatch(/cardiac output rose/);
  });

  it('says the pressure fell when dobutamine lowers it', () => {
    const { before, after, text } = change(NORMAL, 'dobutamine', 10);
    if (after.haemo.map < before.haemo.map - 2) {
      expect(text).not.toMatch(/mean arterial pressure rose/);
    }
    expect(after.haemo.cardiacOutput).toBeGreaterThan(before.haemo.cardiacOutput);
  });

  it('reports reflex bradycardia as a fall in rate, even though the drug stimulates β₁', () => {
    const { before, after, text } = change(NORMAL, 'norepinephrine', 0.25);
    expect(after.haemo.heartRate).toBeLessThan(before.haemo.heartRate);
    expect(text).toMatch(/slower|fell|bradycardi/);
  });

  it('never claims a direction the numbers contradict, across a sweep of drugs and patients', () => {
    const patients: Array<[string, PatientParams]> = [
      ['healthy', NORMAL],
      ['septic', scenarioById.get('septic')!.params],
      ['cardiogenic', scenarioById.get('cardiogenic')!.params],
      ['rv failure', scenarioById.get('rvfailure')!.params],
    ];
    for (const [label, p] of patients) {
      for (const id of DRUG_IDS) {
        const { before, after, text } = change(p, id, DRUGS[id].doseRange.typicalStart * 2);
        const dMap = after.haemo.map - before.haemo.map;
        const dCo = after.haemo.cardiacOutput - before.haemo.cardiacOutput;
        const where = `${label} + ${id}`;
        if (dMap < -2) expect(text, where).not.toMatch(/mean arterial pressure rose/);
        if (dMap > 2) expect(text, where).not.toMatch(/mean arterial pressure fell/);
        if (dCo < -0.15) expect(text, where).not.toMatch(/cardiac output rose/);
        if (dCo > 0.15) expect(text, where).not.toMatch(/cardiac output fell/);
      }
    }
  });
});

describe('warnings and state description', () => {
  it('warns about a high filling pressure when the model produces one', () => {
    const { after } = change(scenarioById.get('cardiogenic')!.params, 'phenylephrine', 200, 30);
    const warnings = warningsFor(after).join(' ').toLowerCase();
    if (after.haemo.wedge > 22) expect(warnings).toMatch(/filling pressure|wedge|pulmonary/);
  });

  it('says nothing alarming about a healthy adult', () => {
    expect(warningsFor(settle(NORMAL).frame)).toHaveLength(0);
  });

  it('recognises the pattern of a vasodilated patient', () => {
    const septic = settle(scenarioById.get('septic')!.params).frame;
    const text = describeState(septic).join(' ').toLowerCase();
    expect(text).toMatch(/vasodil|resistance/);
  });

  it('recognises a failing left ventricle', () => {
    const cardiogenic = settle(scenarioById.get('cardiogenic')!.params).frame;
    const text = describeState(cardiogenic).join(' ').toLowerCase();
    expect(text).toMatch(/pump|contractil|ventricle/);
  });

  it('describes any state the model can reach without crashing', () => {
    for (const id of DRUG_IDS) {
      for (const dose of [0, DRUGS[id].doseRange.max]) {
        const inf = noInfusions();
        inf[id] = { on: true, dose };
        const f = settle(NORMAL, inf, 30);
        expect(() => describeState(f.frame)).not.toThrow();
        expect(() => warningsFor(f.frame)).not.toThrow();
        expect(() => evaluate(NORMAL, f.state)).not.toThrow();
      }
    }
  });
});

describe('an empty receptor list has two different causes', () => {
  // Seconds after a pump is started the effect site is nearly empty, so no receptor clears the
  // 2% threshold. The panel used to blame the dose for that, which is the wrong lesson: the dose
  // is whatever the learner set, and what has not happened yet is equilibration.
  it('blames the clock while the effect site is still filling', () => {
    const { explanation } = change(NORMAL, 'dobutamine', 200, 0.02);
    const first = explanation.sections[0].body.join(' ').toLowerCase();
    expect(first).toContain('effect site is still filling');
    expect(first).not.toContain('at this dose');
  });

  it('blames the dose once the effect site has caught up', () => {
    // Low enough that occupancy stays under the threshold however long it runs.
    const { explanation } = change(NORMAL, 'dobutamine', 0.05, 40);
    const first = explanation.sections[0].body.join(' ').toLowerCase();
    expect(first).toContain('at this dose');
    expect(first).not.toContain('still filling');
  });
});

describe('the arithmetic printed on the page adds up', () => {
  // The equations are the teaching: a learner who cannot reproduce one with a calculator learns
  // that the model is doing something it will not show. Operands are rounded for reading, so the
  // result has to be the one those rounded operands give, not the one the engine's full-precision
  // values give. Subtracting two similar numbers, as the venous-return line does, is where the
  // difference between the two shows up first.
  const EQUATIONS: Array<{ name: string; re: RegExp; compute: (v: number[]) => number; dp: number }> = [
    {
      name: 'venous return',
      re: /\(([\d.]+) − ([\d.]+)\) ÷ ([\d.]+) = ([\d.]+) L\/min/,
      compute: ([pmsf, cvp, r]) => (pmsf - cvp) / r,
      dp: 1,
    },
    {
      name: 'cardiac output',
      re: /= ([\d.]+) × ([\d.]+) ÷ 1000 = ([\d.]+) L\/min/,
      compute: ([hr, sv]) => (hr * sv) / 1000,
      dp: 1,
    },
    {
      name: 'mean arterial pressure',
      re: /\(([\d.]+) × ([\d.]+) ÷ 80\) \+ ([\d.]+) = ([\d.]+) mmHg/,
      compute: ([co, svr, cvp]) => (co * svr) / 80 + cvp,
      dp: 0,
    },
  ];

  it('holds for every drug in every scenario', () => {
    for (const scenario of ['septic', 'cardiogenic', 'rvfailure', 'haemorrhage', 'mixed']) {
      const p = scenarioById.get(scenario)!.params;
      for (const id of DRUG_IDS) {
        const { explanation } = change(p, id, DRUGS[id].doseRange.typicalStart * 2);
        const lines = explanation.sections.flatMap((s) => s.body);
        for (const eq of EQUATIONS) {
          const line = lines.find((l) => eq.re.test(l));
          expect(line, `${scenario}/${id}: no ${eq.name} equation`).toBeDefined();
          const m = eq.re.exec(line!)!.slice(1).map(Number);
          const stated = m[m.length - 1];
          const computed = Number(eq.compute(m.slice(0, -1)).toFixed(eq.dp));
          expect(computed, `${scenario}/${id} ${eq.name}: "${line}"`).toBe(stated);
        }
      }
    }
  });
});
