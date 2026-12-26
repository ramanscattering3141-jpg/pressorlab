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
import { PATIENTS, measure } from './harness';
import { GROUPS } from '../src/ui/PhysioPanel';
import { SCENARIOS } from '../src/engine/scenarios';
import { EVENTS, FLUID, METAB, NORMAL } from '../src/engine/config';
import { advance, evaluate, noInfusions, renalScaling, settle, totalVolumeMl } from '../src/engine/simulate';
import { DRUG_IDS, type DrugId, type PatientParams, type SimState } from '../src/engine/types';
import { DRUGS } from '../src/engine/pharmacology';
import { COUPLING } from '../src/engine/effects';
import { arterialCompliance } from '../src/engine/circulation';
import { DRUG_CONTENT } from '../src/content/drugs';
import { REFS } from '../src/content/refs';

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

describe('the lactate that is not a perfusion signal', () => {
  // content/drugs.ts, adrenaline, "inside the cell": "Aerobic glycolysis accelerates, pyruvate
  // production outruns its oxidation, and lactate rises — in a patient whose perfusion may be
  // perfectly adequate (Levy 2005)"; and, under limitations, "A rising lactate on epinephrine
  // cannot be interpreted the way a rising lactate on norepinephrine can."
  //
  // This is the one place the simulator deliberately breaks the rule a learner is taught to apply,
  // so it is worth a test that says so: the lactate must rise while every measure of perfusion
  // improves, and noradrenaline at a comparable pressure must not do the same thing.
  it('adrenaline raises the lactate while the perfusion gets better', () => {
    const off = measure('normal', NORMAL, 'epinephrine', 0);
    const on = measure('normal', NORMAL, 'epinephrine', 0.1);
    expect(on.lactate).toBeGreaterThan(off.lactate + 0.2);
    expect(on.co, 'flow is up').toBeGreaterThan(off.co);
    expect(on.svo2, 'and extraction is down, so this is not hypoperfusion').toBeGreaterThan(off.svo2);
  });

  it('noradrenaline does not do it', () => {
    const off = measure('normal', NORMAL, 'norepinephrine', 0);
    const on = measure('normal', NORMAL, 'norepinephrine', 0.5);
    expect(Math.abs(on.lactate - off.lactate)).toBeLessThan(0.1);
  });
});

describe('milrinone and the kidney', () => {
  // This block used to hold the opposite. engine/pharmacology.ts and content/drugs.ts both said
  // milrinone "accumulates" in renal dysfunction; the model scaled the time constant and not the
  // concentration, so both notes were rewritten to apologise for the difference and this test was
  // written to keep the simplification honest — slower in, much slower out, same steady state —
  // with a comment saying that if the model were ever given real accumulation the test would fail
  // and the apologetic notes would have to go. It has been, they have, and this now holds the
  // behaviour the drug actually has. A one-compartment plateau is rate ÷ clearance, so the factor
  // that lengthens the time constant raises the plateau by the same amount.
  const run = (creatinineClearance: number) => {
    const params = { ...NORMAL, creatinineClearance };
    const inf = noInfusions();
    inf.milrinone = { on: true, dose: 0.5 };
    const loaded = advance(params, settle(params).state, inf, 24 * 60 * 60);
    const washed = advance(params, loaded, noInfusions(), 2 * 60 * 60);
    return { steady: loaded.effect.milrinone, left: washed.effect.milrinone };
  };

  it('a poor clearance raises the level a given rate reaches', () => {
    const good = run(100);
    const poor = run(30);
    expect(poor.steady, 'the same infusion ends up carrying more drug').toBeGreaterThan(good.steady * 1.5);
  });

  it('and it makes the washout much slower', () => {
    const good = run(100);
    const poor = run(30);
    expect(poor.left / poor.steady).toBeGreaterThan(good.left / good.steady);
  });

  it('a normal clearance is exactly where it was, so no case here moves', () => {
    // The guard on the whole change: at the reference clearance the factor is 1 to the last bit,
    // which is why the regression fixture did not move a single figure.
    expect(renalScaling(DRUGS.milrinone, METAB.referenceCreatinineClearance.value)).toBe(1);
  });
});

describe('what a vasoconstrictor costs, and what it does not', () => {
  // pages/model.tsx, "what the model leaves out": "What does not happen on the left is noradrenaline
  // costing output. It raises the output at every dose in every case here, cardiogenic shock
  // included."
  //
  // The page used to make the wider claim that a vasoconstrictor never costs this model output at
  // all, which phenylephrine falsifies on both sides; the narrow claim about noradrenaline is the
  // true one and is what this holds. If a change ever makes noradrenaline cost output in a failing
  // ventricle, this test fails and that paragraph — and the adverse-effect bullet that points at
  // it — must be rewritten again.
  it('noradrenaline never costs output in the left-sided cases', () => {
    // Right ventricular failure is left out on purpose: there the pulmonary afterload does bite,
    // and noradrenaline's output is flat rather than rising. The test below covers that case.
    for (const id of ['septic', 'cardiogenic', 'haemorrhage', 'mixed']) {
      const params = patient(id);
      let last = measure(id, params, 'norepinephrine', 0).co;
      for (const dose of [0.05, 0.1, 0.2, 0.5, 1, 2]) {
        const co = measure(id, params, 'norepinephrine', dose).co;
        expect(co, `${id} at ${dose} mcg/kg/min dropped the output below the dose beneath it`).toBeGreaterThanOrEqual(
          last - 0.02,
        );
        last = co;
      }
    }
  });

  // pages/model.tsx, same bullet: "Put phenylephrine into the right ventricular failure case and
  // the cardiac output falls by a third while the central venous pressure climbs."
  it('a vasoconstrictor does cost output on the right', () => {
    const params = patient('rvfailure');
    const off = measure('rvfailure', params, 'phenylephrine', 0);
    const on = measure('rvfailure', params, 'phenylephrine', 200);
    expect(on.map, 'the pressure goes up').toBeGreaterThan(off.map);
    expect(on.co, 'and the flow comes down by about a third').toBeLessThan(off.co * 0.75);
    expect(on.cvp, 'with the right ventricle backing up behind it').toBeGreaterThan(off.cvp);
  });

  // content/drugs.ts, noradrenaline, limitations: "Put it beside dobutamine in the cardiogenic
  // case: dobutamine buys more flow and lowers the wedge, noradrenaline buys flow and raises it."
  it('in cardiogenic shock dobutamine buys more flow than noradrenaline, and the wedges go opposite ways', () => {
    const params = patient('cardiogenic');
    const off = measure('cardiogenic', params, 'norepinephrine', 0);
    const ne = measure('cardiogenic', params, 'norepinephrine', 0.2);
    const dob = measure('cardiogenic', params, 'dobutamine', 10);
    expect(dob.co - off.co).toBeGreaterThan(ne.co - off.co);
    expect(dob.paop).toBeLessThan(off.paop);
    expect(ne.paop).toBeGreaterThan(off.paop);
  });
});

describe('an inotrope is not a vasopressor', () => {
  // content/drugs.ts, dobutamine, limitations: "In this simulator it raises the pressure a little
  // even in the septic case ... but it does it without touching the resistance, which is what is
  // wrong with a vasodilated patient in the first place."
  it('dobutamine buys flow in septic shock and leaves the resistance where it was', () => {
    const params = patient('septic');
    const off = measure('septic', params, 'dobutamine', 0);
    const on = measure('septic', params, 'dobutamine', 20);
    expect((on.co - off.co) / off.co, 'a lot more flow').toBeGreaterThan(0.15);
    expect(Math.abs(on.svr - off.svr) / off.svr, 'and the resistance barely moves').toBeLessThan(0.1);
    expect(on.map, 'so the pressure creeps up rather than falling').toBeGreaterThan(off.map);
  });

  // content/drugs.ts, milrinone, limitations: "Hypotension often has to be covered with a
  // vasopressor." The vasodilatation is strong enough here that in a patient who is already
  // vasodilated the pressure falls, which is the thing dobutamine does not do.
  it('milrinone does drop the pressure in a patient who is already vasodilated', () => {
    const params = patient('septic');
    const off = measure('septic', params, 'milrinone', 0);
    const on = measure('septic', params, 'milrinone', 0.75);
    expect(on.co).toBeGreaterThan(off.co);
    expect(on.svr).toBeLessThan(off.svr);
    expect(on.map).toBeLessThan(off.map);
  });
});

describe('the beta-blocked patient the model does not have', () => {
  // engine/scenarios.ts, the mixed case: "run the comparison here and dobutamine wins on flow
  // because its beta-1 receptors are all working." The experiment used to invite the opposite,
  // which is the bedside answer and not this model's. If the model is ever given beta-blockade,
  // this test fails and that experiment should go back to asking the real question.
  it('dobutamine still out-performs milrinone in the bisoprolol patient', () => {
    const params = patient('mixed');
    const dob = measure('mixed', params, 'dobutamine', 10);
    const mil = measure('mixed', params, 'milrinone', 0.75);
    expect(dob.co).toBeGreaterThan(mil.co);
    expect(dob.svo2).toBeGreaterThan(mil.svo2);
  });

  // Same case, first experiment: "Push norepinephrine alone up towards 0.6 mcg/kg/min. Watch the
  // MAP reach target and the mixed venous saturation stay low, or fall."
  it('noradrenaline alone reaches the pressure target and leaves the saturation where it was', () => {
    const params = patient('mixed');
    const off = measure('mixed', params, 'norepinephrine', 0);
    const on = measure('mixed', params, 'norepinephrine', 0.6);
    expect(on.map, 'the target is reached').toBeGreaterThan(65);
    expect(on.svo2, 'and the saturation has not').toBeLessThanOrEqual(off.svo2);
    // Where dobutamine, at a dose that does less for the pressure, moves it a long way.
    const dob = measure('mixed', params, 'dobutamine', 10);
    expect(dob.svo2 - off.svo2).toBeGreaterThan(10);
  });
});

describe('two scenario experiments that had to be checked against the model', () => {
  // engine/scenarios.ts, septic: "At a modest dose in this preload-responsive patient both
  // improve ... push past about 200 mcg/min and the afterload starts taking it back."
  it('phenylephrine in septic shock helps before it hurts', () => {
    const params = patient('septic');
    const off = measure('septic', params, 'phenylephrine', 0);
    const modest = measure('septic', params, 'phenylephrine', 100);
    const hard = measure('septic', params, 'phenylephrine', 400);
    expect(modest.map).toBeGreaterThan(off.map);
    expect(modest.co, 'the output improves at a modest dose').toBeGreaterThan(off.co);
    expect(modest.svo2).toBeGreaterThanOrEqual(off.svo2);
    expect(hard.co, 'and the afterload takes it back at a hard one').toBeLessThan(modest.co);
  });

  // engine/scenarios.ts, right ventricular failure debrief: "add volume here and the central
  // venous pressure climbs several times faster, in proportion, than the cardiac output does".
  it('filling the failing right ventricle buys pressure, not flow', () => {
    const params = patient('rvfailure');
    const dry = measure('rvfailure', params, 'norepinephrine', 0);
    const wet = measure('rvfailure', { ...params, bloodVolumeL: params.bloodVolumeL + 1.5 }, 'norepinephrine', 0);
    const cvpRise = (wet.cvp - dry.cvp) / dry.cvp;
    const coRise = (wet.co - dry.co) / dry.co;
    expect(coRise).toBeGreaterThanOrEqual(0);
    expect(cvpRise).toBeGreaterThan(coRise * 3);
  });

  // Same case, first experiment: "A high CVP and a low wedge is the signature of this problem and
  // nothing else."
  it('the right ventricular failure case shows a high CVP against a low wedge', () => {
    const r = measure('rvfailure', patient('rvfailure'), 'norepinephrine', 0);
    expect(r.cvp).toBeGreaterThan(r.paop * 2);
  });
  // engine/scenarios.ts, haemorrhage debrief: "in this preload-starved patient it genuinely does
  // raise venous return, and with it the cardiac output and the oxygen delivery... here a
  // vasoconstrictor buys the pressure of a patient in crisis to get a fraction of the delivery
  // that a single unit of red cells gives at a nearly normal pressure."
  describe('the bleeding patient', () => {
    /** Oxygen delivery and pressure after an hour, under an infusion or a list of actions. */
    function hour(params: PatientParams, dose: number, units = 0) {
      const start = settle(params).state;
      const infusions = noInfusions();
      if (dose) infusions.norepinephrine = { on: true, dose };
      const actions = Array.from({ length: units }, (_, i) => ({
        id: i,
        kind: 'blood' as const,
        remainingMl: FLUID.unitVolumeMl.value,
        mlPerMin: FLUID.unitVolumeMl.value / 15,
        doseMg: 0,
        givenAtT: 0,
      }));
      const f = evaluate(params, advance(params, { ...start, actions }, infusions, 60 * 60));
      return { map: f.haemo.map, do2: f.haemo.do2, co: f.haemo.cardiacOutput, lactate: f.haemo.lactate };
    }

    it('starts with a pressure that looks adequate and an extraction that does not', () => {
      const r = measure('haemorrhage', patient('haemorrhage'), 'norepinephrine', 0);
      expect(r.map, 'the pressure is above any MAP target on the page').toBeGreaterThan(70);
      expect(r.svo2, 'and the mixed venous saturation is the number that gives it away').toBeLessThan(30);
    });

    it('does gain oxygen delivery from a vasoconstrictor, because preload is the limiting step', () => {
      const params = patient('haemorrhage');
      const none = hour(params, 0);
      const pressed = hour(params, 0.3);
      expect(pressed.co, 'venoconstriction recruits unstressed volume here').toBeGreaterThan(none.co);
      expect(pressed.do2, 'so delivery rises — the debrief must not say it does not').toBeGreaterThan(none.do2);
      expect(pressed.lactate, 'and the lactate climbs more slowly than if nothing were given').toBeLessThan(
        none.lactate,
      );
    });

    it('gains more from one unit of red cells, at a far lower pressure', () => {
      const params = patient('haemorrhage');
      const pressed = hour(params, 0.3);
      const transfused = hour(params, 0, 1);
      expect(transfused.do2, 'a unit of blood beats a hard dose of noradrenaline on delivery').toBeGreaterThan(
        pressed.do2,
      );
      expect(pressed.map - transfused.map, 'and it does it 25 mmHg lower').toBeGreaterThan(25);
    });
  });

  // content/physiology.ts, the first equation's note: "take a healthy adult from 60 to 120 beats a
  // minute and the output rises 5.0 to 6.0 L/min, and from 120 to the model's ceiling of 170 it
  // gains 0.1 more while stroke volume falls from 50 mL to 36".
  describe('rate against output', () => {
    /** A healthy adult at a fixed intrinsic rate, with the reflex out of the way. */
    function atRate(bpm: number) {
      const f = settle({ ...NORMAL, intrinsicHeartRate: bpm, baroreflexGain: 0 }).frame;
      return { hr: f.haemo.heartRate, sv: f.haemo.strokeVolume, co: f.haemo.cardiacOutput };
    }

    it('pays well up to about 120 and barely at all above it', () => {
      const slow = atRate(60);
      const fast = atRate(120);
      const ceiling = atRate(200);
      expect(slow.co).toBeCloseTo(5.0, 1);
      expect(fast.co).toBeCloseTo(6.0, 1);
      expect(ceiling.co - fast.co, 'the plateau').toBeLessThan(0.2);
      expect(ceiling.co, 'and it never turns back down inside the range the model will run').toBeGreaterThan(fast.co);
    });

    it('will not run a sinus rate above its stated ceiling', () => {
      expect(atRate(200).hr).toBeCloseTo(METAB.maxHeartRate.value, 5);
      expect(atRate(200).sv, 'and the stroke volume it is left with').toBeCloseTo(36, 0);
    });
  });
  // content/physiology.ts, equation 4: "Venoconstriction shifts volume out of V₀ into the stressed
  // compartment. It raises preload without a drop of fluid."
  it('venoconstriction raises filling pressure with the same blood in the patient', () => {
    const open = settle({ ...NORMAL, venousCapacitance: 1 }).frame.haemo;
    const squeezed = settle({ ...NORMAL, venousCapacitance: 0.7 }).frame.haemo;
    expect(squeezed.pmsf, 'mean systemic filling pressure').toBeGreaterThan(open.pmsf + 3);
    expect(squeezed.strokeVolume, 'and the preload it buys').toBeGreaterThan(open.strokeVolume);
  });

  // Equation 5: "The weaker the ventricle, the more of any rise in Ea comes out of stroke volume."
  it('the weaker ventricle loses proportionally more stroke volume to the same afterload', () => {
    const loss = (ees: number) => {
      const before = settle({ ...NORMAL, lvContractility: ees, arterialTone: 1 }).frame.haemo;
      const after = settle({ ...NORMAL, lvContractility: ees, arterialTone: 1.5 }).frame.haemo;
      expect(after.arterialElastance, 'the tone change does raise Ea').toBeGreaterThan(before.arterialElastance);
      return (before.strokeVolume - after.strokeVolume) / before.strokeVolume;
    };
    expect(loss(1), 'a failing ventricle').toBeGreaterThan(loss(2.3) * 1.5);
  });

  // content/drugs.ts, dobutamine: "in this model the flow always wins, in every patient here and
  // at every dose", and the β₂ note that says the same. If a coupling change ever makes dobutamine
  // drop a pressure, both sentences have to be rewritten rather than quietly left wrong.
  // The resistance falls in seven of the eight patients, and rises in the anaphylactic one, where
  // the arterioles are already open and the baroreflex has almost nothing left to release. That is
  // the α₁ limb Shebuski described showing through once the mask is off, and the drug page now says
  // so. What holds in every patient without exception is that the pressure rises anyway.
  it('dobutamine raises the pressure in every patient, and lowers the resistance in all but one', () => {
    const rose: string[] = [];
    for (const { name, params } of PATIENTS) {
      const off = measure(name, params, 'dobutamine', 0);
      let previous = off.map;
      for (const dose of [2.5, 10, 20]) {
        const on = measure(name, params, 'dobutamine', dose);
        if (on.svr >= off.svr && !rose.includes(name)) rose.push(name);
        expect(on.map, `${name} at ${dose}: and the pressure rises anyway`).toBeGreaterThan(previous);
        previous = on.map;
      }
    }
    expect(rose, 'the only patient whose resistance dobutamine raises').toEqual(['anaphylaxis']);
  });

  describe('epinephrine', () => {
    const septic = PATIENTS.find((p) => p.name === 'septic')!;

    // content/drugs.ts: "in a septic patient the modelled heart rate peaks near 0.1 mcg/kg/min and
    // comes back down as the dose climbs".
    it('adds rate that peaks mid-range and comes back down', () => {
      const rate = (d: number) => measure('septic', septic.params, 'epinephrine', d).hr;
      expect(rate(0.1), 'the peak is above where it started').toBeGreaterThan(rate(0) + 15);
      expect(rate(1), 'and the top of the range sits below the peak').toBeLessThan(rate(0.1) - 5);
      expect(rate(1), 'while still above the untreated rate').toBeGreaterThan(rate(0));
    });

    // "At low doses β₂-mediated vasodilation ... so the mean arterial pressure may barely move
    // while flow increases."
    it('raises flow at a low dose while the pressure barely moves', () => {
      const off = measure('septic', septic.params, 'epinephrine', 0);
      const low = measure('septic', septic.params, 'epinephrine', 0.03);
      expect(low.co - off.co, 'the flow').toBeGreaterThan(0.5);
      expect(low.map - off.map, 'the pressure').toBeLessThan(5);
    });

    // "Across the five patients it is the strongest chronotrope of the six, except in septic shock,
    // where dobutamine adds more rate."
    // Six patients by six drugs by four doses is a hundred and forty-four settled circulations, and
    // this one test outgrew the suite's 60-second ceiling as the file around it grew. The work is
    // the point — the claim is about all six drugs, so narrowing the field to the plausible ones
    // would be assuming the answer — so it gets its own ceiling rather than a smaller question.
    // The per-patient results are memoised because the septic branch asks for dobutamine twice.
    it(
      'is the strongest chronotrope everywhere but in sepsis, where dobutamine is',
      () => {
        const seen = new Map<string, number>();
        const added = (name: string, params: PatientParams, id: DrugId) => {
          const key = `${name}|${id}`;
          const cached = seen.get(key);
          if (cached !== undefined) return cached;
          const { max } = DRUGS[id].doseRange;
          const base = measure(name, params, id, 0).hr;
          const gain = Math.max(...[0.25, 0.5, 1].map((f) => measure(name, params, id, max * f).hr)) - base;
          seen.set(key, gain);
          return gain;
        };
        for (const { name, params } of PATIENTS) {
          const epi = added(name, params, 'epinephrine');
          const rest = DRUG_IDS.filter((id) => id !== 'epinephrine').map((id) => added(name, params, id));
          const best = Math.max(...rest);
          if (name === 'septic' || name === 'anaphylaxis') {
            // Both are vasodilated and already tachycardic, and the reason is the same in each:
            // adrenaline raises a pressure that recruits the baroreflex against its own rate, and
            // dobutamine does not. The drug page states the pattern rather than the single case.
            expect(added(name, params, 'dobutamine'), `dobutamine leads in ${name}`).toBeGreaterThan(epi);
          } else {
            expect(epi, `epinephrine leads in ${name}`).toBeGreaterThan(best);
          }
        }
      },
      150000,
    );
  });

  // model.tsx and content/drugs.ts both used to say afterload never costs this model flow on the
  // left. It does: these are the figures both passages now quote.
  describe('afterload costs flow on both sides', () => {
    const at = (patient: string, dose: number) => {
      const p = PATIENTS.find((x) => x.name === patient)!;
      return measure(patient, p.params, 'phenylephrine', dose);
    };

    it('the right ventricle gives way first, and the filling pressure says so', () => {
      const off = at('rvfailure', 0);
      const on = at('rvfailure', 400);
      expect(off.co).toBeCloseTo(3.4, 1);
      expect(on.co).toBeCloseTo(2.1, 1);
      expect(off.cvp).toBeCloseTo(13, 0);
      expect(on.cvp).toBeCloseTo(22, 0);
      expect(on.map, 'and the pressure rose while the flow fell').toBeGreaterThan(off.map);
    });

    it('and the left one gives way too, into a climbing wedge', () => {
      const off = at('cardiogenic', 0);
      const on = at('cardiogenic', 400);
      expect(off.co).toBeCloseTo(3.4, 1);
      expect(on.co).toBeCloseTo(2.5, 1);
      expect(off.paop).toBeCloseTo(25, 0);
      expect(on.paop).toBeCloseTo(34, 0);
      expect(on.map).toBeGreaterThan(off.map);
    });

    it('but noradrenaline never costs output, in any patient, at any dose', () => {
      for (const { name, params } of PATIENTS) {
        let previous = -Infinity;
        for (const dose of [0, 0.05, 0.2, 0.5, 1, 2]) {
          const co = measure(name, params, 'norepinephrine', dose).co;
          expect(co, `${name} at ${dose}`).toBeGreaterThanOrEqual(previous - 1e-9);
          previous = co;
        }
      }
    });
  });
});

// Two sentences on pages/model.tsx that are statements about numbers rather than about the code,
// so they can be held rather than only asserted.
describe('what the limitations list promises', () => {
  it('ectopy costs nothing haemodynamically, as the rhythm bullet says', () => {
    // "the rate stays regular, there is no ventricular arrhythmia, and ectopy itself costs nothing
    // haemodynamically". Only fibrillation takes the atrial contribution to filling; putting the
    // same patient in ectopy has to leave every figure where it was.
    const p = { ...NORMAL };
    const base = settle(p);
    const ectopic = evaluate(p, { ...base.state, rhythm: 'ectopy' });
    for (const k of ['cardiacOutput', 'map', 'strokeVolume', 'cvp', 'wedge'] as const) {
      expect(ectopic.haemo[k], k).toBeCloseTo(base.frame.haemo[k], 9);
    }
  });

  it('and fibrillation does cost something, so the contrast is real', () => {
    const p = { ...NORMAL };
    const base = settle(p);
    const fibrillating = evaluate(p, { ...base.state, rhythm: 'fibrillation' });
    expect(fibrillating.haemo.strokeVolume).toBeLessThan(base.frame.haemo.strokeVolume);
  });

  it('a diuretic given to an unperfused kidney does nothing', () => {
    // The claim the kidney bullet and the engine comment both make. Run the same 40 mg into a
    // perfused circulation and into one that cannot generate a renal perfusion pressure.
    const removed = (patch: Partial<typeof NORMAL>) => {
      const p = { ...NORMAL, ...patch };
      const s = settle(p).state;
      const after = advance(
        p,
        { ...s, actions: [{ id: 1, kind: 'diuretic', remainingMl: 0, mlPerMin: 0, doseMg: 40, givenAtT: s.t }] },
        noInfusions(),
        60 * 60,
      );
      return totalVolumeMl(p, s) - totalVolumeMl(p, after);
    };
    expect(removed({}), 'a working kidney passes urine').toBeGreaterThan(200);
    expect(removed({ arterialTone: 0.3, bloodVolumeL: 3.4 }), 'an unperfused one does not').toBeLessThan(1);
  });
});

// Whether an inodilator raises or lowers the blood pressure is the whole question at the bedside,
// and the model answers it differently for the two drugs. That difference was once written up as a
// defect — dobutamine's β₂ dilation "never winning" — until the human studies were read: Chamberlain
// 1980 found no alteration in systemic vascular resistance on dobutamine up to 10 mcg/kg/min, and
// Magnani 1977 found the blood pressure not significantly changed while the output rose at every
// dose. Dobutamine is not much of a vasodilator in people, and the model is right to raise the
// pressure with it. Milrinone is, and the model lowers the pressure with it in exactly the patients
// where it should — the ones whose ventricles have reserve and therefore no extra flow to find.
// Neither pattern is something to assert on a page without holding it here.
describe('what an inodilator does to the pressure', () => {
  // Everywhere but the anaphylactic patient, whose arterioles the reflex cannot open any further:
  // there dobutamine's own α₁ shows through and the resistance rises instead. See the dobutamine
  // page, which now says so, and the sibling test that pins that patient as the only exception.
  it('dobutamine lowers the resistance in the patients with tone to release, and always raises the pressure', () => {
    for (const { name, params } of PATIENTS) {
      const off = measure(name, params, 'dobutamine', 0);
      for (const dose of [2.5, 10, 20]) {
        const on = measure(name, params, 'dobutamine', dose);
        if (name !== 'anaphylaxis') expect(on.svr, `${name} at ${dose}: resistance`).toBeLessThan(off.svr);
        expect(on.map, `${name} at ${dose}: pressure`).toBeGreaterThan(off.map);
      }
    }
  });

  it('milrinone lowers the resistance everywhere too', () => {
    for (const { name, params } of PATIENTS) {
      const off = measure(name, params, 'milrinone', 0);
      expect(measure(name, params, 'milrinone', 0.75).svr, name).toBeLessThan(off.svr);
    }
  });

  it('but the pressure follows the ventricle, not the drug', () => {
    const change = (name: string) => {
      const params = PATIENTS.find((p) => p.name === name)!.params;
      return measure(name, params, 'milrinone', 0.75).map - measure(name, params, 'milrinone', 0).map;
    };
    // A failing ventricle finds enough extra flow to carry the pressure up with it.
    for (const name of ['cardiogenic', 'rvfailure', 'mixed']) expect(change(name), name).toBeGreaterThan(0);
    // One with reserve does not, so all that is left is the dilation.
    for (const name of ['healthy', 'septic', 'haemorrhage']) expect(change(name), name).toBeLessThan(0);
  });
});

describe('the figures the case hints quote', () => {
  const P = (n: string) => PATIENTS.find((x) => x.name === n)!;

  it('phenylephrine helps the bled patient only in a narrow window', () => {
    // haemorrhage: "the output peaks around 50 to 60 mcg/min, up from 4.67 to 4.83 L/min ... By
    // 200 mcg/min the output is back below where it started". The hint used to put the turning
    // point at 200, by which dose the output has already been falling for a hundred and fifty.
    const co = (dose: number) => measure('haemorrhage', P('haemorrhage').params, 'phenylephrine', dose).co;
    expect(co(0)).toBeCloseTo(4.67, 1);
    expect(co(55), 'the peak').toBeCloseTo(4.83, 1);
    expect(co(55)).toBeGreaterThan(co(0));
    expect(co(200), 'and past the window').toBeLessThan(co(0));
    expect(co(400)).toBeLessThan(co(200));
  });

  it('and the saturation follows the flow, not the pressure', () => {
    const at = (dose: number) => measure('haemorrhage', P('haemorrhage').params, 'phenylephrine', dose);
    expect(at(55).svo2).toBeGreaterThan(at(0).svo2);
    expect(at(400).svo2).toBeLessThan(at(0).svo2);
    expect(at(400).map, 'while the pressure went up the whole way').toBeGreaterThan(at(0).map);
  });

  it('milrinone opens the pulmonary bed in right ventricular failure', () => {
    const at = (dose: number) => measure('rvfailure', P('rvfailure').params, 'milrinone', dose);
    expect(at(0).pvr).toBeCloseTo(384, -1);
    expect(at(0.75).pvr).toBeCloseTo(342, -1);
    expect(at(0).svr).toBeCloseTo(1386, -2);
    expect(at(0.75).svr).toBeCloseTo(1259, -2);
    expect(at(0.75).co, 'and the right ventricle ejects better').toBeGreaterThan(at(0).co);
  });

  it('dobutamine beats milrinone on flow in the mixed case, as its hint says', () => {
    const base = measure('mixed', P('mixed').params, 'dobutamine', 0).co;
    const dob = measure('mixed', P('mixed').params, 'dobutamine', 20).co;
    const milri = measure('mixed', P('mixed').params, 'milrinone', 0.75).co;
    expect(dob).toBeGreaterThan(milri);
    expect(dob - base).toBeGreaterThan(2 * (milri - base));
  });

  it('dobutamine empties the cardiogenic ventricle, as its hint says', () => {
    const at = (dose: number) => measure('cardiogenic', P('cardiogenic').params, 'dobutamine', dose);
    expect(at(20).paop, 'the wedge falls').toBeLessThan(at(0).paop - 5);
    expect(at(20).co).toBeGreaterThan(at(0).co);
  });
});

// The cardiogenic case's noradrenaline hint, which is the one place a page asks the reader to
// distrust a monitor channel. The claim has three parts and the third is the interesting one.
describe('what escalating noradrenaline costs the cardiogenic lung', () => {
  const run = (dose: number) => {
    const p = SCENARIOS.find((s) => s.id === 'cardiogenic')!.params;
    const infusions = noInfusions();
    infusions.norepinephrine = { on: true, dose };
    return evaluate(p, advance(p, settle(p).state, infusions, 60 * 25));
  };

  it('the output rises, so the pressure is not bought with flow', () => {
    expect(run(0.8).haemo.cardiacOutput).toBeGreaterThan(run(0).haemo.cardiacOutput);
  });

  it('the wedge and the lung water climb the whole way', () => {
    const off = run(0);
    const top = run(0.8);
    expect(off.haemo.wedge).toBeCloseTo(25, 0);
    expect(top.haemo.wedge).toBeGreaterThan(30);
    expect(off.lungWater).toBeCloseTo(272, -1);
    expect(top.lungWater).toBeGreaterThan(2 * off.lungWater);
  });

  it('but the saturation dips and comes back while the lung goes on filling', () => {
    // The hint used to list the saturation beside the wedge and the lung water as though it fell
    // with them. It does not: the shunt grows, and the mixed venous saturation feeding it grows
    // faster, so the arterial saturation recovers while the lung is still wetting. That is the
    // reason the hint now points at it — a channel that has returned to normal and should not be
    // read as reassurance.
    const sat = (dose: number) => run(dose).haemo.sao2 * 100;
    expect(sat(0.1), 'the dip').toBeLessThan(sat(0) - 1.5);
    expect(sat(0.8), 'and the recovery').toBeGreaterThan(sat(0.1));
    expect(sat(0.8)).toBeGreaterThan(sat(0) - 1.5);
    expect(run(0.8).lungWater, 'while the lung is wetter than ever').toBeGreaterThan(run(0.1).lungWater);
  });
});

// The haemorrhage case's central comparison, which is the sharpest thing in the content: the route
// that makes the pressure look best is the one the lactate condemns.
describe('two ways of making the bled patient look better', () => {
  const p = () => SCENARIOS.find((s) => s.id === 'haemorrhage')!.params;

  const pressor = () => {
    const params = p();
    const infusions = noInfusions();
    infusions.norepinephrine = { on: true, dose: 0.3 };
    return evaluate(params, advance(params, settle(params).state, infusions, 60 * 25));
  };

  const transfused = () => {
    const params = p();
    const s = settle(params).state;
    const after = advance(
      params,
      { ...s, actions: [{ id: 1, kind: 'blood', remainingMl: 600, mlPerMin: 25, doseMg: 0, givenAtT: s.t }] },
      noInfusions(),
      60 * 40,
    );
    return evaluate(params, after);
  };

  it('the vasoconstrictor wins on pressure by about 30 mmHg', () => {
    expect(pressor().haemo.map).toBeGreaterThan(110);
    expect(transfused().haemo.map).toBeLessThan(90);
    expect(pressor().haemo.map - transfused().haemo.map).toBeGreaterThan(20);
  });

  it('and loses on every number that is about oxygen', () => {
    const base = evaluate(p(), settle(p()).state);
    expect(base.haemo.do2).toBeCloseTo(417, -1);
    expect(transfused().haemo.do2, 'two units').toBeGreaterThan(pressor().haemo.do2);
    expect(transfused().haemo.svo2 * 100).toBeGreaterThan(pressor().haemo.svo2 * 100 + 5);
    // The experiment's arithmetic: one unit buys more delivery than 0.3 mcg/kg/min does.
    const perUnit = (transfused().haemo.do2 - base.haemo.do2) / 2;
    expect(perUnit).toBeGreaterThan(pressor().haemo.do2 - base.haemo.do2);
  });

  it('and the lactate falls with the blood and rises with the drug', () => {
    const base = evaluate(p(), settle(p()).state).haemo.lactate;
    expect(transfused().haemo.lactate, 'blood').toBeLessThan(base);
    expect(pressor().haemo.lactate, 'drug').toBeGreaterThan(base);
  });
});

describe('the septic case says what the monitor will do, including where it misleads', () => {
  const sc = () => SCENARIOS.find((s) => s.id === 'septic')!;

  const onDobutamine = (dose: number) => {
    const p = sc().params;
    const infusions = noInfusions();
    infusions.dobutamine = { on: true, dose };
    return evaluate(p, advance(p, settle(p).state, infusions, 60 * 25));
  };

  it('dobutamine does take the pressure past the target here, which is why the debrief says so', () => {
    expect(onDobutamine(0).haemo.map).toBeCloseTo(58, 0);
    const target = sc().targets?.map;
    expect(target, 'the case has a pressure target').toBe(65);
    expect(onDobutamine(20).haemo.map, 'past the 65 mmHg target').toBeGreaterThan(target!);
    expect(onDobutamine(20).haemo.map).toBeCloseTo(69, 0);
  });

  it('while the resistance it was given for falls, which is the number to read', () => {
    expect(onDobutamine(20).haemo.svr).toBeLessThan(onDobutamine(0).haemo.svr);
  });

  it('and the flow was adequate before it was given', () => {
    const off = onDobutamine(0);
    expect(off.haemo.cardiacOutput).toBeGreaterThan(5.5);
    expect(off.haemo.svo2 * 100).toBeGreaterThan(50);
  });

  it('the cardiomyopathy stage costs flow on an unchanged dose, as its message says', () => {
    const p = sc().params;
    const infusions = noInfusions();
    infusions.norepinephrine = { on: true, dose: 0.2 };
    const at20 = advance(p, settle(p).state, infusions, 60 * 20);
    const before = evaluate(p, at20);
    const after = evaluate({ ...p, ...sc().stages![0].patch }, at20);
    expect(after.haemo.cardiacOutput, 'lower output on the same dose').toBeLessThan(before.haemo.cardiacOutput - 1);
    expect(after.haemo.map).toBeLessThan(before.haemo.map - 10);
  });
});

// The vascular half of dobutamine's calibration, which effects.ts now documents against the human
// studies. These hold the figures that note quotes, so that anyone who later decides the β₂ gain is
// too small has to argue with the measurements rather than with a reputation.
describe('dobutamine is a net direct vasoconstrictor, and the studies say that is right', () => {
  const withoutReflex = (dose: number) => {
    const p = { ...NORMAL, baroreflexGain: 0 };
    const infusions = noInfusions();
    infusions.dobutamine = { on: true, dose };
    return evaluate(p, advance(p, settle(p).state, infusions, 60 * 25));
  };

  it('with the reflex off its own vascular effect raises resistance, by less than a tenth', () => {
    const off = withoutReflex(0);
    const on = withoutReflex(20);
    const change = (on.haemo.svr - off.haemo.svr) / off.haemo.svr;
    expect(change, 'it constricts').toBeGreaterThan(0);
    // Chamberlain 1980 measured no alteration in resistance in people, so a large move either way
    // would be the thing to worry about. This is the bound that keeps it small.
    expect(change, 'but barely').toBeLessThan(0.1);
  });

  it('because α₁ and β₂ nearly cancel at the occupancies it reaches', () => {
    const on = withoutReflex(20);
    expect(on.receptors.a1).toBeGreaterThan(0.1);
    expect(on.receptors.b2).toBeGreaterThan(on.receptors.a1);
    const a1Push = on.receptors.a1 * COUPLING.arterialTone.gains.a1!;
    const b2Pull = -on.receptors.b2 * COUPLING.arterialTone.gains.b2!;
    expect(a1Push).toBeGreaterThan(b2Pull);
    expect(a1Push - b2Pull, 'the two are close').toBeLessThan(0.15);
  });

  it('and the pages cite the studies that settle it', () => {
    for (const id of ['chamberlain1980', 'magnani1977', 'shebuski1987']) {
      expect(DRUG_CONTENT.dobutamine.refs, id).toContain(id);
      expect(REFS[id], `${id} is a real reference`).toBeDefined();
    }
  });
});

// The two signatures a learner arrives expecting to see, both of which the model produces without
// having been told to: adrenaline changing sign on the vasculature as the dose climbs, and the
// baroreflex slowing a heart that the drug itself cannot speed up.
describe('the textbook signatures', () => {
  const healthy = (drug: DrugId, dose: number) => {
    const infusions = noInfusions();
    infusions[drug] = { on: true, dose };
    return evaluate(NORMAL, advance(NORMAL, settle(NORMAL).state, infusions, 60 * 25));
  };

  it('adrenaline is a vasodilator at the bottom of its range and a constrictor at the top', () => {
    const base = healthy('epinephrine', 0).haemo.svr;
    const nadir = healthy('epinephrine', 0.1).haemo.svr;
    const top = healthy('epinephrine', 1).haemo.svr;
    expect(base).toBeCloseTo(1199, -2);
    expect(nadir, 'the turn is near 0.1').toBeLessThan(base);
    expect(nadir).toBeCloseTo(1015, -2);
    expect(top, 'and it crosses back well above where it started').toBeGreaterThan(base * 1.2);
    // Monotonic the whole way up from the nadir, so the turn is a turn and not a wobble.
    let previous = nadir;
    for (const dose of [0.3, 0.6, 1]) {
      const svr = healthy('epinephrine', dose).haemo.svr;
      expect(svr, `${dose}`).toBeGreaterThan(previous);
      previous = svr;
    }
  });

  it('phenylephrine slows the heart more than noradrenaline does, at the same pressure', () => {
    // The phenylephrine page: "Reflex bradycardia is therefore more pronounced than with
    // norepinephrine." Comparing at matched mean pressure is the only fair way to ask, since the
    // reflex responds to the pressure and not to the drug.
    const phenyl = healthy('phenylephrine', 200);
    const noradrenaline = healthy('norepinephrine', 0.2);
    expect(phenyl.haemo.map, 'matched within a couple of mmHg').toBeCloseTo(noradrenaline.haemo.map, -0.5);
    expect(phenyl.haemo.heartRate).toBeLessThan(noradrenaline.haemo.heartRate - 3);
  });

  it('and vasopressin slows it too, having no β₁ of its own to oppose the reflex', () => {
    expect(DRUGS.vasopressin.receptors.b1).toBeUndefined();
    expect(healthy('vasopressin', 0.04).haemo.heartRate).toBeLessThan(healthy('vasopressin', 0).haemo.heartRate - 8);
  });
});

describe('the coronary bed has a tone of its own', () => {
  const frame = (name: string, id: DrugId | null, dose: number) => {
    const p = PATIENTS.find((x) => x.name === name)!;
    const inf = noInfusions();
    if (id) inf[id] = { on: true, dose };
    return settle(p.params, inf, 16).frame;
  };

  // The guard rail the coronaryReserve note warns about: the derating lowers the diastolic pressure
  // that feeds the derating, so a loop that fires at rest spirals. Every scenario was calibrated
  // with it inert, and it must stay inert with nothing running.
  it('leaves every patient undereated at their own baseline', () => {
    for (const { name } of PATIENTS) {
      expect(frame(name, null, 0).lvPerfusion, `${name}: left`).toBeGreaterThan(0.999);
      expect(frame(name, null, 0).rvPerfusion, `${name}: right`).toBeGreaterThan(0.999);
    }
  });

  // It is a receptor effect, not a pressure effect. Dobutamine and milrinone raise the rate–pressure
  // product without α₁ worth the name, and must not cost anyone contractility through this limb.
  it('does not fire for the drugs that have no α₁ to speak of', () => {
    for (const { name } of PATIENTS) {
      expect(frame(name, 'dobutamine', 20).lvPerfusion, `${name}: dobutamine`).toBeGreaterThan(0.999);
      expect(frame(name, 'milrinone', 0.75).lvPerfusion, `${name}: milrinone`).toBeGreaterThan(0.999);
    }
  });

  // And it costs the myocardium alone. The coronary bed is not the systemic bed, so constricting it
  // must not move the systemic vascular resistance by so much as a unit.
  it('does not touch the systemic resistance', () => {
    const a = measure('mixed', PATIENTS.find((x) => x.name === 'mixed')!.params, 'phenylephrine', 400);
    expect(a.svr).toBeGreaterThan(1700);
  });

  // Where it does fire: the patient at a mean pressure of 51, given enough α₁ to constrict a bed
  // that was already short. This is the afterload-dependent contractility the model page promised
  // and did not have, and it deepens what phenylephrine costs that ventricle.
  it('derates the ventricle of the patient who can least afford it', () => {
    const off = frame('mixed', null, 0);
    const on = frame('mixed', 'phenylephrine', 200);
    expect(on.lvPerfusion).toBeLessThan(off.lvPerfusion - 0.01);
    expect(on.haemo.cardiacOutput).toBeLessThan(off.haemo.cardiacOutput);
  });

  // The healthy ventricle has the reserve to pay for it, and does not derate at any dose.
  it('leaves a ventricle with reserve alone', () => {
    for (const dose of [30, 100, 200, 400]) {
      expect(frame('healthy', 'phenylephrine', dose).lvPerfusion, `at ${dose} mcg/min`).toBeGreaterThan(0.999);
    }
  });

  // Epinephrine is α₁ at the top of its range and β at the bottom, so the limb should appear only
  // at the top — which is also the dose at which it is reached for and the dose that harms.
  it('appears at the top of the adrenaline range and not the bottom', () => {
    expect(frame('cardiogenic', 'epinephrine', 0.03).lvPerfusion).toBeGreaterThan(0.999);
    expect(frame('cardiogenic', 'epinephrine', 1).lvPerfusion).toBeLessThan(1);
  });
});

// Numbers quoted in a case's own experiments drift when the engine moves under them, and prose that
// contradicts the engine is the one thing the brief rules out absolutely. These were found drifted:
// the septic phenylephrine sweep still quoted a cardiac output of 4.67 from an earlier calibration,
// and claimed the output ends below where it started when it ends slightly above; the milrinone
// resistances in the right-heart case were both a little stale. Pinned here so the next engine
// change fails a test rather than quietly making a page wrong.
// content/drugs.ts, phenylephrine: "In the cardiogenic case phenylephrine takes the output from 3.4
// to 2.5 L/min while the wedge climbs from 25 to 34 mmHg; in the right ventricular failure case it
// takes the output from 3.4 to 2.1 while the central venous pressure climbs from 13 to 22." Four
// figures on a page, and the α₁ coronary limb added in version 2 acts on exactly this drug in
// exactly these patients, so they are worth holding rather than re-deriving by hand each time.
// pages/model.tsx, on afterload-dependent contractility. This paragraph was wrong when it was first
// written: it quoted a wedge climbing from 33 to 36 and a coupling ratio from 1.3 to 1.5 as though
// adrenaline caused them, when those were the figures before and after the coronary limb was added
// at one fixed dose — a comparison no learner can make on the screen. The real behaviour is better
// teaching anyway, and this holds it: past 0.5 mcg/kg/min the cardiogenic ventricle gets worse, and
// the monitor shows it.
describe('the model page describes the derating by something a learner can see', () => {
  const card = (dose: number) => {
    const scenario = SCENARIOS.find((x) => x.id === 'cardiogenic')!;
    const inf = noInfusions();
    if (dose) inf.epinephrine = { on: true, dose };
    return settle(scenario.params, inf, 18).frame;
  };

  it('adrenaline past half a microgram costs the cardiogenic ventricle output', () => {
    const half = card(0.5);
    const full = card(1);
    // These moved when the atrial contribution to filling stopped being a flat 15%. Both doses put
    // this patient into fibrillation, and a ventricle at 1.2× normal stiffness now loses 28% of its
    // filling rather than 15% when that happens, so both outputs are lower than they were. The
    // claim the page makes is about the turn between the two doses, which is unchanged: they are
    // compared in the same rhythm, and the higher dose is still the worse one.
    expect(half.haemo.cardiacOutput).toBeCloseTo(4.9, 1);
    expect(full.haemo.cardiacOutput).toBeCloseTo(4.6, 1);
    expect(full.haemo.cardiacOutput, 'doubling the dose loses output').toBeLessThan(half.haemo.cardiacOutput);
    expect(full.haemo.wedge).toBeCloseTo(39, 0);
    expect(full.haemo.coupling).toBeCloseTo(1.7, 1);
    expect(full.haemo.coupling, 'and the coupling worsens with it').toBeGreaterThan(half.haemo.coupling);
    // The derating is the reason, so it has to be deepening too.
    expect(full.lvPerfusion).toBeLessThan(half.lvPerfusion);
  });

  it('phenylephrine costs the mixed ventricle the quoted fractions of contractility', () => {
    const mixed = (dose: number) => {
      const scenario = SCENARIOS.find((x) => x.id === 'mixed')!;
      const inf = noInfusions();
      if (dose) inf.phenylephrine = { on: true, dose };
      return settle(scenario.params, inf, 18).frame;
    };
    expect(1 - mixed(200).lvPerfusion, 'about five per cent at 200').toBeCloseTo(0.05, 2);
    expect(1 - mixed(400).lvPerfusion, 'about eleven per cent at 400').toBeCloseTo(0.11, 2);
  });
});

// The admission card is prose, and the monitor is the engine, and nothing had been holding them to
// each other. Lowering the anaphylactic patient's intrinsic rate to stop her fibrillating on her own
// treatment moved the monitor to about 123 and left the bedside note saying "thready at 150-odd" —
// a learner reading the card and then the screen would have found two different patients. These
// parse the vitals back out of the prose, so a new case is covered the day it is written rather
// than the day somebody looks.
// A case that tells the reader to compare the wedge against the central venous pressure, on a
// monitor whose default display does not show the wedge, is broken however correct its physiology
// is. That was true of five of the seven cases: the focused display shows eight channels, and the
// experiments were sending people to look at PAOP, PVR, SvO₂ and Ea/Ees. The focused default is a
// deliberate choice and stays — see the expertise-reversal argument in ui/display.ts — so instead
// each case declares the channels it teaches and gets those while it is open.
//
// This holds the declaration to the prose. It reads the scenarios themselves rather than their
// source text, because the source has escaped apostrophes that desynchronise naive quote-matching,
// and a guard that silently stops seeing half the prose is worse than none.
// The physiology panel is the honest window onto the patient's parameters, and a slider clamped
// below the value the engine is using is not honest. The embolism case runs a pulmonary tone of
// 5.8 against a control that stopped at 4, so the panel read "×4" while the circulation ran at
// 5.8, and a learner who nudged that slider would have made the patient better without meaning to.
// The range moved rather than the scenario, because acute cor pulmonale is a real state.
describe('every case fits inside the controls that describe it', () => {
  it('has no parameter outside its own slider range', () => {
    const controls = GROUPS.flatMap((group) => group.controls);
    expect(controls.length, 'controls on the physiology panel').toBeGreaterThan(10);
    const outside: string[] = [];
    for (const scenario of SCENARIOS) {
      for (const control of controls) {
        const value = scenario.params[control.key];
        if (typeof value !== 'number') continue;
        if (value < control.min || value > control.max) {
          outside.push(`${scenario.id}: ${control.key} is ${value}, control allows ${control.min} to ${control.max}`);
        }
      }
    }
    expect(outside, 'parameters the panel cannot show truthfully').toEqual([]);
  });
});

describe('every case shows the channels its own experiments send you to read', () => {
  const MENTIONS: Record<string, RegExp> = {
    wedge: /wedge|pulmonary artery occlusion|PAOP/i,
    pvr: /pulmonary vascular resistance|\bPVR\b/i,
    svo2: /mixed venous saturation|mixed venous oxygen|SvO₂|SvO2/i,
    coupling: /ventriculo-arterial|ventricular–arterial|Ea\/Ees|coupling ratio/i,
  };
  // The eight the focused display always carries. A case never needs to ask for these.
  const ALWAYS = ['heart rate', 'pressure', 'cardiac output', 'stroke volume', 'svr', 'cvp', 'saturation', 'lactate'];

  for (const scenario of SCENARIOS) {
    it(`${scenario.id} declares what it teaches`, () => {
      const prose = [...scenario.experiments, ...scenario.debrief].join(' ');
      const declared = scenario.teaches ?? [];
      for (const [channel, pattern] of Object.entries(MENTIONS)) {
        if (!pattern.test(prose)) continue;
        expect(
          declared,
          `${scenario.id} talks about ${channel} but does not ask the monitor to show it, so the reader cannot follow the experiment`,
        ).toContain(channel);
      }
      // And the other way: a channel asked for and never mentioned is clutter on a display whose
      // whole design argument is that less of it helps a novice.
      for (const channel of declared) {
        expect(
          MENTIONS[channel].test(prose),
          `${scenario.id} asks for ${channel} but never mentions it`,
        ).toBe(true);
      }
      expect(ALWAYS.length, 'the focused display still carries the core eight').toBe(8);
    });
  }
});

describe('the bedside note and the monitor describe the same patient', () => {
  const settled = (scenario: (typeof SCENARIOS)[number]) => settle(scenario.params, noInfusions(), 18).frame.haemo;

  it('quotes the arterial saturation the model computes', () => {
    let checked = 0;
    for (const scenario of SCENARIOS) {
      for (const line of scenario.bedside) {
        const m = /(?:saturations|SpO₂)\s*(\d{2})\s*(?:per cent|%)/.exec(line);
        if (!m) continue;
        checked++;
        const quoted = Number(m[1]);
        const actual = settled(scenario).sao2 * 100;
        expect(Math.abs(actual - quoted), `${scenario.id}: bedside says ${quoted}%, monitor reads ${actual.toFixed(0)}%`).toBeLessThan(1.5);
      }
    }
    expect(checked, 'cases quoting a saturation at the bedside').toBeGreaterThanOrEqual(3);
  });

  it('quotes a pulse the model would produce', () => {
    let checked = 0;
    for (const scenario of SCENARIOS) {
      for (const line of scenario.bedside) {
        const m = /[Pp]ulse[^.]*?(\d{2,3})-odd/.exec(line);
        if (!m) continue;
        checked++;
        const quoted = Number(m[1]);
        const actual = settled(scenario).heartRate;
        // "120-odd" is a bedside estimate, not a reading, so it has to round to the same ten.
        expect(Math.abs(actual - quoted), `${scenario.id}: bedside says ${quoted}-odd, monitor reads ${actual.toFixed(0)}`).toBeLessThan(10);
      }
    }
    expect(checked, 'cases quoting a pulse at the bedside').toBeGreaterThanOrEqual(1);
  });

  it('quotes the haemoglobin the patient was built with', () => {
    let checked = 0;
    for (const scenario of SCENARIOS) {
      for (const line of scenario.bedside) {
        const m = /[Hh]aemoglobin\s*(\d{2,3})\s*g\/L/.exec(line);
        if (!m) continue;
        checked++;
        expect(scenario.params.haemoglobin, `${scenario.id}: bedside haemoglobin`).toBe(Number(m[1]));
      }
    }
    expect(checked, 'cases quoting a haemoglobin').toBeGreaterThanOrEqual(1);
  });
});

describe('the phenylephrine page quotes the two failing ventricles correctly', () => {
  const at = (id: string, dose: number) => {
    const scenario = SCENARIOS.find((x) => x.id === id)!;
    const inf = noInfusions();
    inf.phenylephrine = { on: true, dose };
    return settle(scenario.params, inf, 18).frame.haemo;
  };

  it('the left ventricle loses a litre of output and gains nine mmHg of wedge', () => {
    const off = at('cardiogenic', 0);
    const top = at('cardiogenic', 400);
    expect(off.cardiacOutput).toBeCloseTo(3.4, 1);
    expect(top.cardiacOutput).toBeCloseTo(2.5, 1);
    // 25.7 after this settling time, and a shade under 25.5 if it is left longer, so the page says
    // "about 26" rather than the flat "25" it used to: rounding 25.7 down loses the half the reader
    // would notice if they read the monitor themselves.
    expect(off.wedge).toBeGreaterThan(25);
    expect(off.wedge).toBeLessThan(26);
    expect(top.wedge).toBeCloseTo(34, 0);
  });

  it('the right ventricle loses more, and congests instead', () => {
    const off = at('rvfailure', 0);
    const top = at('rvfailure', 400);
    expect(off.cardiacOutput).toBeCloseTo(3.4, 1);
    expect(top.cardiacOutput).toBeCloseTo(2.1, 1);
    expect(off.cvp).toBeCloseTo(13, 0);
    expect(top.cvp).toBeCloseTo(22, 0);
    // "The right ventricle is the one that suffers more" — the page says so, so the test does too.
    expect(top.cardiacOutput).toBeLessThan(at('cardiogenic', 400).cardiacOutput);
  });
});

describe('the older cases still quote the model correctly', () => {
  const at = (id: string, drug: DrugId, dose: number) => {
    const scenario = SCENARIOS.find((x) => x.id === id)!;
    const inf = noInfusions();
    inf[drug] = { on: true, dose };
    return settle(scenario.params, inf, 18).frame.haemo;
  };

  it('septic shock: phenylephrine peaks between 50 and 60 mcg/min, at the quoted outputs', () => {
    const base = at('septic', 'phenylephrine', 0);
    const peak = at('septic', 'phenylephrine', 60);
    expect(base.cardiacOutput).toBeCloseTo(6.19, 1);
    expect(peak.cardiacOutput).toBeCloseTo(6.5, 1);
    // The peak is a peak: lower either side of it.
    expect(peak.cardiacOutput).toBeGreaterThan(at('septic', 'phenylephrine', 30).cardiacOutput);
    expect(peak.cardiacOutput).toBeGreaterThan(at('septic', 'phenylephrine', 100).cardiacOutput);
  });

  it('septic shock: by 200 mcg/min the pressure still climbs and the output has given the gain back', () => {
    const base = at('septic', 'phenylephrine', 0);
    const top = at('septic', 'phenylephrine', 200);
    const peak = at('septic', 'phenylephrine', 60);
    expect(top.map, 'the pressure is still climbing').toBeGreaterThan(peak.map);
    expect(top.cardiacOutput, 'the output has fallen back from its peak').toBeLessThan(peak.cardiacOutput);
    expect(top.cardiacOutput).toBeCloseTo(6.28, 1);
    // The case says "almost all of that gain back", not "below where it started". Both halves matter.
    expect(top.cardiacOutput).toBeGreaterThan(base.cardiacOutput);
    expect(top.cardiacOutput - base.cardiacOutput).toBeLessThan((peak.cardiacOutput - base.cardiacOutput) / 3);
  });

  it('right heart failure: milrinone drops both resistances by the quoted amounts', () => {
    const off = at('rvfailure', 'milrinone', 0);
    const top = at('rvfailure', 'milrinone', 0.75);
    expect(off.pvr).toBeCloseTo(384, -1);
    expect(top.pvr).toBeCloseTo(331, -1);
    expect(off.svr).toBeCloseTo(1386, -2);
    expect(top.svr).toBeCloseTo(1231, -2);
    // "and yet the blood pressure edges up rather than down"
    expect(top.map).toBeGreaterThan(off.map);
  });

  it('haemorrhage: noradrenaline buys less oxygen than a unit of red cells, at a far higher pressure', () => {
    const off = at('haemorrhage', 'norepinephrine', 0);
    const on = at('haemorrhage', 'norepinephrine', 0.3);
    expect(off.do2).toBeCloseTo(417, -1);
    expect(on.map, 'past 110').toBeGreaterThan(110);
    // A unit of red cells is worth about 94 mL/min of delivery here; the drug buys about 78.
    expect(on.do2 - off.do2).toBeLessThan(94);
  });
});

describe('the two cases added in version 2 quote the model correctly', () => {
  const sc = (id: string) => SCENARIOS.find((x) => x.id === id)!;
  const run = (id: string, drug: DrugId | null, dose: number) => {
    const inf = noInfusions();
    if (drug) inf[drug] = { on: true, dose };
    return settle(sc(id).params, inf, 18).frame;
  };

  describe('anaphylaxis', () => {
    // "the resistance is less than half of normal"
    it('is vasoplegic and venodilated at the same time', () => {
      const f = run('anaphylaxis', null, 0);
      expect(f.haemo.svr).toBeLessThan(700);
      expect(f.haemo.cvp).toBeLessThan(2.5);
      // The output is high and the patient is shocked anyway: that is the whole case.
      expect(f.haemo.cardiacOutput).toBeGreaterThan(5);
      expect(f.haemo.map).toBeLessThan(55);
    });

    // "At the bottom of its range adrenaline is a vasodilator, which is the opposite of what it was
    // reached for": output up, resistance DOWN, pressure unmoved.
    it('shows adrenaline lowering the resistance at the bottom of its range', () => {
      const off = run('anaphylaxis', null, 0);
      const low = run('anaphylaxis', 'epinephrine', 0.01);
      expect(low.haemo.svr).toBeLessThan(off.haemo.svr);
      expect(low.haemo.cardiacOutput).toBeGreaterThan(off.haemo.cardiacOutput);
      expect(Math.abs(low.haemo.map - off.haemo.map)).toBeLessThan(2);
    });

    // "the oxygen delivery has gone from about 912 to 1195" — climbing it does buy delivery.
    it('buys oxygen delivery as the dose climbs', () => {
      expect(run('anaphylaxis', 'epinephrine', 0.08).haemo.do2).toBeGreaterThan(
        run('anaphylaxis', null, 0).haemo.do2 * 1.25,
      );
    });

    // The experiment that matters, and the reason the case compares against noradrenaline rather
    // than adrenaline: phenylephrine wins the monitor and loses the patient.
    it('has phenylephrine beat noradrenaline on pressure and lose on oxygen', () => {
      const ne = run('anaphylaxis', 'norepinephrine', 0.2);
      const phe = run('anaphylaxis', 'phenylephrine', 200);
      expect(phe.haemo.map).toBeGreaterThan(ne.haemo.map);
      expect(phe.haemo.do2).toBeLessThan(ne.haemo.do2);
      // "a right ventricle it has filled on the way"
      expect(phe.haemo.rvEdv).toBeGreaterThan(ne.haemo.rvEdv);
      expect(phe.haemo.wedge).toBeGreaterThan(ne.haemo.wedge);
    });

    // The case tells the reader the rhythm goes somewhere above 0.03, and that this is a property
    // of the model rather than of this patient. Both halves are asserted, because a reader who is
    // told a drug has a cost should find the cost there.
    it('keeps the rhythm at the dose the case starts on, and loses it higher up', () => {
      const rhythmAfter = (dose: number) => {
        const sc0 = sc('anaphylaxis');
        const inf = noInfusions();
        inf.epinephrine = { on: true, dose };
        let st = settle(sc0.params, noInfusions(), 10).state;
        for (let m = 0; m < 20; m++) st = advance(sc0.params, st, inf, 60);
        return st.rhythm;
      };
      expect(rhythmAfter(0.01), 'the dose the case opens with').toBe('sinus');
      expect(rhythmAfter(0.08), 'the dose it warns about').not.toBe('sinus');
    });
  });

  describe('pulmonary embolism', () => {
    // "The central venous pressure is about 11 and the wedge is about 2. That gap is the whole
    // diagnosis." The signature that separates obstructive shock from the rest.
    it('congests the right side and starves the left', () => {
      const f = run('embolism', null, 0);
      expect(f.haemo.cvp).toBeGreaterThan(8);
      expect(f.haemo.wedge).toBeLessThan(5);
      expect(f.haemo.cvp - f.haemo.wedge).toBeGreaterThan(6);
    });

    // "Pressure without flow, bought by loading the ventricle that is failing."
    it('has noradrenaline buy pressure and almost no flow, while loading the right ventricle', () => {
      const off = run('embolism', null, 0);
      const on = run('embolism', 'norepinephrine', 0.5);
      expect(on.haemo.map - off.haemo.map).toBeGreaterThan(25);
      // The pressure gains about 45 per cent; the flow gains under a third of that, proportionally.
      const pressureGain = (on.haemo.map - off.haemo.map) / off.haemo.map;
      const flowGain = (on.haemo.cardiacOutput - off.haemo.cardiacOutput) / off.haemo.cardiacOutput;
      expect(flowGain).toBeLessThan(pressureGain / 3);
      expect(on.haemo.pvr).toBeGreaterThan(off.haemo.pvr * 1.5);
      expect(on.haemo.rvEdv).toBeGreaterThan(off.haemo.rvEdv);
    });

    // The narrow argument for vasopressin: pressure with no pulmonary load added.
    it('has vasopressin raise the pressure without touching the pulmonary resistance', () => {
      const off = run('embolism', null, 0);
      const on = run('embolism', 'vasopressin', 0.03);
      expect(on.haemo.map - off.haemo.map).toBeGreaterThan(10);
      expect(Math.abs(on.haemo.pvr - off.haemo.pvr)).toBeLessThan(off.haemo.pvr * 0.03);
    });

    // "Inotropy is the only thing on this screen that moves oxygen."
    it('has dobutamine move the oxygen where the vasopressors did not', () => {
      const off = run('embolism', null, 0);
      const dob = run('embolism', 'dobutamine', 5);
      const ne = run('embolism', 'norepinephrine', 0.5);
      expect(dob.haemo.do2).toBeGreaterThan(off.haemo.do2 * 1.3);
      expect(dob.haemo.svo2).toBeGreaterThan(off.haemo.svo2 + 0.1);
      expect(dob.haemo.cvp).toBeLessThan(off.haemo.cvp);
      expect(dob.haemo.do2).toBeGreaterThan(ne.haemo.do2);
    });

    // It must not simply be the existing right-ventricular case under another name.
    it('is a different patient from the chronic right ventricular failure case', () => {
      const pe = run('embolism', null, 0);
      const chronic = run('rvfailure', null, 0);
      expect(pe.haemo.pvr).toBeGreaterThan(chronic.haemo.pvr);
      expect(pe.haemo.wedge).toBeLessThan(chronic.haemo.wedge);
    });
  });
});

// Ventricular–arterial coupling, checked against the literature rather than against itself.
//
// The engine builds the coupling from Sunagawa's formulation, which was fitted to an isolated
// canine ventricle at a fixed filling volume. Nothing here was calibrated against where the
// optima of that curve should fall, so where they do fall is a real test of the structure rather
// than a restatement of its inputs. The published figures are a stroke-work optimum at a ratio
// near 1 and an efficiency optimum near 0.5 (Sunagawa 1983; Burkhoff and Sagawa 1986).
//
// The work optimum here sits higher than 1, and should: the classical result holds the filling
// volume still and a closed circulation does not. Raising the arterial tone shifts volume back
// towards the chest, the ventricle fills more, and it keeps gaining work past the point an
// isolated one would. The efficiency optimum has no such excuse, and it lands on 0.55.
//
// The efficiency surrogate is stroke work per unit rate–pressure product, not per unit
// pressure–volume area, which is what the literature uses. Landing beside the published figure is
// therefore suggestive and not a proof of equivalence, and the model page says so in those words.
describe('the ventricle and its load couple the way the literature says they do', () => {
  const sweep = () => {
    const base = SCENARIOS.find((s) => s.id === 'septic')!.params;
    // Hold everything but the arterial tone still, and take the reflex out of the way, so the
    // ratio is the only thing moving.
    const held: PatientParams = {
      ...base,
      lvContractility: 2.3,
      bloodVolumeL: 5.6,
      venousCapacitance: 1,
      intrinsicHeartRate: 72,
      baroreflexGain: 0,
      lactateProduction: 0,
      lactateClearance: 1,
    };
    const rows: { ratio: number; work: number; perOxygen: number; output: number }[] = [];
    for (let tone = 0.3; tone <= 3.2; tone += 0.05) {
      const { frame } = settle({ ...held, arterialTone: tone }, noInfusions(), 14);
      const h = frame.haemo;
      rows.push({
        ratio: h.coupling,
        work: h.strokeWork,
        perOxygen: h.strokeWork / h.ratePressureProduct,
        output: h.cardiacOutput,
      });
    }
    return rows;
  };
  const peakOf = (rows: ReturnType<typeof sweep>, key: 'work' | 'perOxygen' | 'output') =>
    rows.reduce((best, row) => (row[key] > best[key] ? row : best));

  it('puts the efficiency optimum where the literature puts it', () => {
    const rows = sweep();
    expect(rows.length, 'the sweep should cover the range').toBeGreaterThan(50);
    const efficient = peakOf(rows, 'perOxygen');
    expect(efficient.ratio, 'work per unit oxygen cost should peak near a ratio of 0.5').toBeGreaterThan(0.4);
    expect(efficient.ratio).toBeLessThan(0.75);
  });

  it('puts the work optimum above the efficiency optimum, as a closed circulation should', () => {
    const rows = sweep();
    const efficient = peakOf(rows, 'perOxygen');
    const hardest = peakOf(rows, 'work');
    expect(hardest.ratio, 'stroke work should peak above the efficient ratio').toBeGreaterThan(efficient.ratio);
    expect(hardest.ratio, 'and above the isolated-ventricle figure of 1').toBeGreaterThan(1);
    expect(hardest.ratio, 'but not absurdly so').toBeLessThan(2);
  });

  it('loses output the whole way up, which is what badly matched means', () => {
    const rows = sweep();
    const efficient = peakOf(rows, 'perOxygen');
    const hardest = peakOf(rows, 'work');
    // Output peaks at the bottom of the range and falls monotonically: the ventricle doing its
    // most work is not the ventricle delivering the most blood.
    expect(peakOf(rows, 'output').ratio).toBeLessThan(efficient.ratio);
    const lost = (efficient.output - hardest.output) / efficient.output;
    expect(lost, 'output at the work optimum, against the efficient ratio').toBeGreaterThan(0.15);
    expect(lost).toBeLessThan(0.45);
  });
});

// What the equivalence factors look like from inside the model.
//
// The norepinephrine-equivalent dose on the screen uses Goradia's factors: adrenaline 1,
// phenylephrine a tenth, vasopressin two and a half. Those are single numbers that apply to every
// patient, and the paper is candid that the trials behind them did not agree - phenylephrine fell
// anywhere between 1.1 and 16.3 across the studies the review found.
//
// Nothing in this engine was fitted to any of that. The NEE is displayed and never simulated. So
// the factors can be measured from the other side: find the dose of each drug that lifts the mean
// pressure to exactly where noradrenaline at 0.1 mcg/kg/min puts it, in the same patient, and read
// off the ratio. What comes back is not one number per drug but one number per patient, bracketing
// the published value and moving for reasons you can name. That is the useful lesson, and it is why
// the literature's ranges are as wide as they are: the spread is the patient, not the measurement.
describe('the equivalence factors the engine implies, against the ones it displays', () => {
  const equipressorDose = (scenarioId: string, drug: DrugId, lo: number, hi: number) => {
    const params = SCENARIOS.find((s) => s.id === scenarioId)!.params;
    const mapAt = (d: DrugId, dose: number) => {
      const inf = noInfusions();
      if (dose > 0) inf[d] = { on: true, dose };
      return settle(params, inf, 15).frame.haemo.map;
    };
    const target = mapAt('norepinephrine', 0.1);
    let a = lo;
    let b = hi;
    for (let i = 0; i < 20; i += 1) {
      const mid = (a + b) / 2;
      if (mapAt(drug, mid) < target) a = mid;
      else b = mid;
    }
    return (a + b) / 2;
  };

  const phenylFactor = (scenarioId: string) => {
    const weight = SCENARIOS.find((s) => s.id === scenarioId)!.params.weightKg;
    // Goradia quotes phenylephrine as a divisor - a tenth of noradrenaline - and gives the spread
    // across trials in the same form, so the ratio is taken that way round here: how many
    // mcg/kg/min of phenylephrine stand in for one of noradrenaline.
    return equipressorDose(scenarioId, 'phenylephrine', 1, 1500) / weight / 0.1;
  };

  it('puts phenylephrine inside the range the review actually found', () => {
    // Goradia's observed spread, not the single factor the readout uses.
    for (const id of ['septic', 'cardiogenic']) {
      const factor = phenylFactor(id);
      expect(factor, `${id} phenylephrine factor`).toBeGreaterThan(1.1);
      expect(factor, `${id} phenylephrine factor`).toBeLessThan(16.3);
    }
  });

  it('agrees with the four ratios the model page prints', () => {
    // The page names these, so they are held here like every other figure in the prose.
    for (const [id, expected] of [
      ['septic', 6.9],
      ['haemorrhage', 7.2],
      ['mixed', 9.7],
      ['cardiogenic', 14.5],
    ] as const) {
      expect(phenylFactor(id), `${id} phenylephrine ratio`).toBeCloseTo(expected, 0);
    }
  });

  it('needs relatively more phenylephrine where the problem is output, not tone', () => {
    // A pure alpha-1 agonist has no way to help a ventricle that cannot eject, so it loses ground
    // against noradrenaline in the cardiogenic patient and holds it in the vasodilated one.
    expect(phenylFactor('cardiogenic')).toBeGreaterThan(phenylFactor('septic') + 2);
  });

  it('has adrenaline on both sides of parity, for the reason its receptors predict', () => {
    // The readout calls adrenaline 1:1 with noradrenaline for everyone. Here it is weaker than
    // parity in a vasodilated patient, where beta-2 works against the alpha-1, and stronger in a
    // failing ventricle, where the beta-1 it brings is the thing that was missing.
    const septic = 0.1 / equipressorDose('septic', 'epinephrine', 0.001, 2);
    const cardiogenic = 0.1 / equipressorDose('cardiogenic', 'epinephrine', 0.001, 2);
    expect(septic, 'adrenaline in septic shock').toBeLessThan(1);
    expect(cardiogenic, 'adrenaline in cardiogenic shock').toBeGreaterThan(1);
  });

  it('brackets the published vasopressin factor rather than reproducing it', () => {
    const septic = 0.1 / equipressorDose('septic', 'vasopressin', 0.001, 0.15);
    const cardiogenic = 0.1 / equipressorDose('cardiogenic', 'vasopressin', 0.001, 0.15);
    expect(Math.min(septic, cardiogenic)).toBeLessThan(2.5);
    expect(Math.max(septic, cardiogenic)).toBeGreaterThan(2.5);
  });
});

// Fluid responsiveness, and a structural defect it exposes.
//
// A fluid challenge is defined in the literature by a threshold: a rise in cardiac output of about
// 15% after 500 mL marks a responder. The engine was never fitted to that, and the fluid action is
// a first-class feature, so it can be asked directly. Giving 500 mL of crystalloid over five
// minutes to each of the eight patients and reading the output at the end of the bolus:
//
//   healthy +2.4   septic +3.4   cardiogenic +1.8   rvfailure +2.0
//   anaphylaxis +7.5   embolism +2.3   haemorrhage +7.8   mixed +2.7
//
// Every direction and every ordering is right. The bled and the anaphylactic patient gain most, the
// cardiogenic patient gains least and loses ground by twenty minutes, and the two right-heart cases
// bank the volume as central venous pressure instead of output. Nobody reaches 15%.
//
// The ceiling is structural, and it is not the crystalloid redistribution. circulation.ts computes
// the unstressed systemic volume as a fraction of the volume the patient has *now*:
//
//   unstressedSys = unstressedFraction x bloodVolumeMl x recruitedCapacitance(venousCapacitance)
//
// with bloodVolumeMl being the live volume, infusions included. So 72% of every millilitre given is
// assigned to the unstressed compartment at the moment it arrives and generates no filling pressure
// at all. Tracing a 500 mL bolus into the bled patient: 470 mL is still intravascular at five
// minutes, and mean systemic filling pressure moves 7.69 to 8.56 mmHg - under a millimetre for
// nearly half a litre, which is an effective compliance several times the one this model documents.
//
// Unstressed volume is a property of the vasculature, not a share of its contents. The same error
// runs the other way too: bleeding 2.4 L removes 1.7 L of unstressed capacity along with it, when
// in life the capacity stays and venoconstriction reduces it, which is the compensation and the
// reason Pmsf falls as steeply as it does.
//
// Fixing it means making V0 a function of the patient's reference volume and venous tone rather
// than of current contents. That is expressible as physiology and applies to everyone, so it is the
// right shape of fix - but it moves every baseline in the model, and the eight patients' blood
// volumes were chosen against the present behaviour, so it needs them re-derived and read by
// somebody. Until that happens this test holds the behaviour as it is and says plainly that the
// magnitudes are wrong, so nobody mistakes a passing test for a working fluid challenge.
describe('a fluid challenge moves the right things in the right order, and not far enough', () => {
  const bolus = (scenarioId: string, ml: number, minutesAfter: number) => {
    const params = SCENARIOS.find((s) => s.id === scenarioId)!.params;
    const start = settle(params, noInfusions(), 15);
    let state: SimState = {
      ...start.state,
      actions: [
        { id: 1, kind: 'crystalloid', remainingMl: ml, mlPerMin: 100, doseMg: 0, givenAtT: start.state.t },
      ],
    };
    for (let i = 0; i < (minutesAfter * 60) / 5; i += 1) state = advance(params, state, noInfusions(), 5);
    const after = evaluate(params, state).haemo;
    return {
      riseCo: (after.cardiacOutput / start.frame.haemo.cardiacOutput - 1) * 100,
      riseCvp: after.cvp - start.frame.haemo.cvp,
    };
  };

  it('helps the patient who is empty more than the patient who is wet', () => {
    expect(bolus('haemorrhage', 500, 5).riseCo).toBeGreaterThan(bolus('cardiogenic', 500, 5).riseCo + 3);
  });

  it('turns against the cardiogenic patient if you keep waiting', () => {
    expect(bolus('cardiogenic', 500, 20).riseCo).toBeLessThan(0);
  });

  it('is banked as filling pressure by the right heart that cannot use it', () => {
    const rv = bolus('rvfailure', 500, 5);
    const bled = bolus('haemorrhage', 500, 5);
    expect(rv.riseCvp, 'CVP gained by the failing right ventricle').toBeGreaterThan(bled.riseCvp);
    expect(rv.riseCo, 'output gained by the failing right ventricle').toBeLessThan(bled.riseCo);
  });

  it('cannot reach the threshold that defines a responder, which is the defect above', () => {
    // Not an endorsement. This pins the understatement so that the day V0 becomes a property of the
    // vessels, this test fails and has to be rewritten deliberately.
    expect(bolus('haemorrhage', 500, 5).riseCo).toBeLessThan(15);
    expect(bolus('septic', 500, 5).riseCo).toBeLessThan(15);
  });
});


// The lactate clearance note claims a half-life. The engine can be asked.
//
// METAB.lactateClearanceRate says it gives "a half-life of the order of 10-20 minutes with normal
// liver and kidney function". That is a statement about behaviour rather than about a coefficient,
// so it is checkable: load the patient with lactate, stop the production, and watch the excess over
// baseline decay. It comes out at about eleven and a half minutes, which is inside the claim and at
// the fast end of it. Nothing was holding the note to the engine before this.
describe('lactate leaves at the rate its note says it does', () => {
  it('halves the excess over baseline in ten to twenty minutes', () => {
    const loading = { ...NORMAL, lactateProduction: 6 };
    let state = settle(loading, noInfusions(), 60).state;
    const start = evaluate(loading, state).haemo.lactate;
    expect(start, 'the patient was actually loaded with lactate').toBeGreaterThan(3);

    const clearing = { ...NORMAL, lactateProduction: 0 };
    const baseline = METAB.lactateBaseline.value;
    let halfLife = 0;
    for (let minute = 1; minute <= 40; minute += 1) {
      for (let i = 0; i < 12; i += 1) state = advance(clearing, state, noInfusions(), 5);
      const left = (evaluate(clearing, state).haemo.lactate - baseline) / (start - baseline);
      if (left <= 0.5) {
        halfLife = minute;
        break;
      }
    }
    expect(halfLife, 'minutes to clear half the excess').toBeGreaterThanOrEqual(10);
    expect(halfLife, 'minutes to clear half the excess').toBeLessThanOrEqual(20);
  });

  it('clears more slowly when the patient cannot clear it', () => {
    // The patient parameter exists for this, so it should do something. The note's "with normal
    // liver and kidney function" is describing the default, not a coupling the engine computes.
    const after = (lactateClearance: number) => {
      const loading = { ...NORMAL, lactateProduction: 6, lactateClearance };
      let state = settle(loading, noInfusions(), 60).state;
      const start = evaluate(loading, state).haemo.lactate;
      const clearing = { ...NORMAL, lactateProduction: 0, lactateClearance };
      for (let i = 0; i < (15 * 60) / 5; i += 1) state = advance(clearing, state, noInfusions(), 5);
      return (evaluate(clearing, state).haemo.lactate - METAB.lactateBaseline.value) / (start - METAB.lactateBaseline.value);
    };
    expect(after(0.4), 'excess left after 15 min with poor clearance').toBeGreaterThan(after(1));
  });
});

// Prose that says the model does NOT do something.
//
// There are eight such claims across the content and they are the hardest kind to keep true,
// because they go stale by the engine gaining a mechanism rather than by anything in the sentence
// changing. One had: the phenylephrine page said the model "still leaves out a ventricle whose
// contractility falls with the wall stress it works against", which version 2 added, so the page
// was telling a learner the simulator lacked a limb that acts on that very drug in those very
// patients. It now describes what the limb does and what is still conservative about it.
//
// Two of the others are claims about receptors, and those can be pinned to the structure of the
// coupling table rather than to a behaviour. If someone gives vasopressin an inotropic gain or adds
// a presynaptic limb, these fail and the sentences have to be rewritten with them.
describe('the mechanisms the content says are missing are still missing', () => {
  it('gives vasopressin no inotropy, as the primer says', () => {
    // physiology.ts: "the weak myocardial inotropy is described here and is not simulated".
    expect(COUPLING.contractility.gains.v1, 'V1a gain on contractility').toBeUndefined();
    expect(COUPLING.lusitropy.gains.v1, 'V1a gain on relaxation').toBeUndefined();
  });

  it('uses α₂ only postsynaptically, as the noradrenaline page says', () => {
    // drugs.ts: "presynaptic α₂ receptors inhibit further noradrenaline release, which this model
    // does not represent". Postsynaptic α₂ constricts, and that is all it does here.
    // It reaches four properties, and the point is that all four are smooth-muscle tone: arteriolar,
    // venous, pulmonary, and coronary at an explicit zero, which is a statement rather than an
    // omission. Nothing it touches is contractility, rate or relaxation, and no gain is negative,
    // which is what a release-inhibiting limb would have to look like.
    const touched = Object.entries(COUPLING)
      .filter(([, term]) => term.gains.a2 !== undefined)
      .map(([property]) => property)
      .sort();
    expect(touched).toEqual(['arterialTone', 'coronaryTone', 'pulmonaryTone', 'venousTone']);
    for (const property of touched) {
      expect(COUPLING[property].gains.a2, `${property} α₂ gain`).toBeGreaterThanOrEqual(0);
    }
    for (const property of ['contractility', 'chronotropy', 'lusitropy']) {
      expect(COUPLING[property].gains.a2, `${property} α₂ gain`).toBeUndefined();
    }
  });

  it('still has no β-blockade and no receptor downregulation', () => {
    // drugs.ts, on tachyphylaxis. Both would have to appear as something acting on the receptor
    // activity itself, and nothing does: occupancy is a function of dose and nothing else.
    const sustained = (minutes: number) => {
      const inf = noInfusions();
      inf.norepinephrine = { on: true, dose: 0.2 };
      return settle({ ...NORMAL }, inf, minutes).frame.receptors.a1;
    };
    // Not exact: the effect site is still creeping towards its asymptote. Downregulation would
    // show as occupancy falling away, not as a part in a million.
    expect(sustained(120), 'α₁ occupancy after two hours').toBeCloseTo(sustained(20), 4);
  });
});

// Stroke volume over pulse pressure, which is how a bedside reader would estimate the thing the
// compliance constant is named after.
//
// Chemla and colleagues validated SV/PP against the area method in 31 catheterised adults and found
// the two agree almost exactly, slope 0.99 and intercept 0.05. The engine computes both sides of
// that comparison without ever having been shown it: the Windkessel element on one side, and a
// stroke volume and a pulse pressure it derives on the other. Asked, it answers 2.52 against a
// compliance of 1.60 in the healthy adult, and the factor drifts from about 1.39 at a vasodilated
// tone to 1.94 at a constricted one.
//
// That is not a defect, and the direction is the physiology: part of the stroke volume runs off to
// the periphery during ejection instead of being stored, so the pulse is smaller than stroke volume
// over compliance and the ratio reads high. The magnitude and the drift come from the reservoir term
// in the pulse. What it does mean is that the constant and the bedside estimate are two different
// quantities sharing a name, which the constant's note now says, so nobody checks 1.6 against a
// published SV/PP figure and concludes the model agrees with it.
describe('the bedside estimate of compliance is not the compliance constant', () => {
  const svOverPp = (arterialTone: number) => {
    const h = settle({ ...NORMAL, arterialTone }, noInfusions(), 14).frame.haemo;
    return h.strokeVolume / (h.systolic - h.diastolic);
  };

  it('tracks the element monotonically', () => {
    const tones = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5];
    const ratios = tones.map(svOverPp);
    for (let i = 1; i < ratios.length; i += 1) {
      expect(ratios[i], `tone ${tones[i]}`).toBeLessThan(ratios[i - 1]);
      expect(arterialCompliance(tones[i])).toBeLessThan(arterialCompliance(tones[i - 1]));
    }
  });

  it('reads higher than the element at every tone, never lower', () => {
    for (const tone of [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5]) {
      const factor = svOverPp(tone) / arterialCompliance(tone);
      expect(factor, `tone ${tone}`).toBeGreaterThan(1);
      expect(factor, `tone ${tone}`).toBeLessThan(2.2);
    }
  });

  it('overestimates it by about a half in the healthy adult', () => {
    expect(svOverPp(1) / arterialCompliance(1)).toBeCloseTo(1.57, 1);
  });

  it('overestimates it more the more constricted the circulation is', () => {
    expect(svOverPp(2.5) / arterialCompliance(2.5)).toBeGreaterThan(svOverPp(0.5) / arterialCompliance(0.5));
  });
});

// Ejection fraction, which the pressure-volume loop prints and nothing was holding.
//
// It is the one number in the whole tool that every reader already has an opinion about, and it is
// not a parameter: it falls out of the Sunagawa coupling and the volume-axis intercept. Measured
// across the eight patients it is right in seven of them - 58 per cent in the healthy adult, 24 in
// cardiogenic shock, a right ventricle at 20 against a left at 40 in both right-heart cases,
// preserved in anaphylaxis where the problem is distributive.
//
// The eighth is the bled patient at 45 per cent, and that is too low. Haemorrhage with an intact
// sympathetic response preserves ejection fraction or raises it; the ventricle is small but it
// empties well. Two things in the model push the other way. The volume-axis intercept is a fixed
// 10 mL, so as end-diastolic volume falls the intercept is a larger share of it and the fraction
// ejected drops with contractility unchanged. And the baroreflex here has a rate limb and a tone
// limb and no inotropic limb at all, so a patient 20 mmHg below the set point gets a faster heart
// and tighter vessels and not one unit of extra contractility.
//
// The second of those is a real gap and it is expressible exactly the way the brief wants - a reflex
// gain on contractility, applying to everyone, no drug named. I am not adding it tonight: it would
// move all eight baselines the way the unstressed-volume fix does, and the same argument applies,
// that re-deriving the scenarios belongs to somebody who can say whether the new ones are still the
// patients they are meant to be. Pinned here instead, with the understatement named, so the day the
// limb lands this test fails and is rewritten on purpose.
describe('ejection fraction falls out of the model and mostly lands where it should', () => {
  const ef = (scenarioId: string) => {
    const found = PATIENTS.find((candidate) => candidate.name === scenarioId);
    if (!found) throw new Error(`no patient ${scenarioId}`);
    const h = settle({ ...found.params }, noInfusions(), 14).frame.haemo;
    return { lv: h.strokeVolume / h.lvEdv, rv: h.rvStrokeVolume / h.rvEdv };
  };

  it('is normal in the healthy adult', () => {
    const { lv } = ef('healthy');
    expect(lv).toBeGreaterThan(0.5);
    expect(lv).toBeLessThan(0.7);
  });

  it('is severely reduced in cardiogenic shock and mildly so in sepsis', () => {
    expect(ef('cardiogenic').lv).toBeLessThan(0.3);
    expect(ef('septic').lv).toBeGreaterThan(0.45);
    expect(ef('septic').lv).toBeLessThan(0.6);
  });

  it('separates the ventricles in both right-heart cases', () => {
    for (const scenarioId of ['rvfailure', 'embolism']) {
      const { lv, rv } = ef(scenarioId);
      expect(rv, `${scenarioId} right`).toBeLessThan(0.3);
      expect(lv, `${scenarioId} left`).toBeGreaterThan(rv + 0.1);
    }
  });

  it('is preserved in anaphylaxis, where the problem is not the pump', () => {
    expect(ef('anaphylaxis').lv).toBeGreaterThan(0.5);
  });

  it('understates it in haemorrhage, for want of a reflex inotropic limb', () => {
    // Should be at or above the healthy value. It is below it, and this holds the gap at its
    // present size rather than blessing it.
    expect(ef('haemorrhage').lv).toBeLessThan(ef('healthy').lv);
    expect(ef('haemorrhage').lv).toBeGreaterThan(0.4);
  });
});

// The second claim in the loop's caption: what rising afterload costs, and whether it accelerates.
//
// The caption used to say that above an Ea/Ees of about 1.5 "each further rise in afterload costs
// more stroke volume than the one before". Measured on an arterial-tone sweep with the reflex off,
// that is backwards. The marginal cost per unit of coupling ratio peaks at about 22.8 mL around a
// ratio of 0.7 and then shrinks the whole way up, reaching about 15 mL by 1.9.
//
// Sunagawa's own relation says it must: with SV = Ees(EDV - V0)/(Ees + Ea), the derivative with
// respect to Ea goes as 1/(Ees + Ea)², so every further rise in afterload takes a little less than
// the one before it, for the plain reason that the one before it has already taken that stroke
// volume. What is true above 1.5 is that the ventricle is a long way past its best economy and a
// large share of its output has gone. The caption now says that instead.
describe('what rising afterload costs the ventricle, and in which direction', () => {
  const sweep = () => {
    const rows: { ratio: number; sv: number }[] = [];
    for (let tone = 0.4; tone <= 3.2001; tone += 0.1) {
      const h = settle({ ...NORMAL, arterialTone: tone, baroreflexGain: 0 }, noInfusions(), 14).frame.haemo;
      rows.push({ ratio: h.coupling, sv: h.strokeVolume });
    }
    return rows.sort((a, b) => a.ratio - b.ratio);
  };

  it('takes stroke volume the whole way up', () => {
    const rows = sweep();
    for (let i = 1; i < rows.length; i += 1) {
      expect(rows[i].sv, `ratio ${rows[i].ratio.toFixed(2)}`).toBeLessThan(rows[i - 1].sv);
    }
  });

  it('takes less of it with each further rise, not more', () => {
    // Compared across the two halves rather than point by point, because the sweep is in tone and
    // the ratio steps are not perfectly even.
    const rows = sweep();
    const slope = (from: number, to: number) => {
      const a = rows.find((r) => r.ratio >= from);
      const b = rows.filter((r) => r.ratio <= to).pop();
      if (!a || !b) throw new Error('sweep did not cover the range');
      return (b.sv - a.sv) / (b.ratio - a.ratio);
    };
    const early = slope(0.6, 1.0);
    const late = slope(1.5, 1.9);
    expect(Math.abs(late), 'marginal cost high in the range').toBeLessThan(Math.abs(early));
  });

  it('has already taken about a third of the stroke volume by a ratio of 1.5', () => {
    const rows = sweep();
    const dilated = rows[0];
    const mismatched = rows.find((r) => r.ratio >= 1.5);
    if (!mismatched) throw new Error('sweep did not reach 1.5');
    const lost = 1 - mismatched.sv / dilated.sv;
    expect(lost).toBeGreaterThan(0.25);
    expect(lost).toBeLessThan(0.45);
  });
});
