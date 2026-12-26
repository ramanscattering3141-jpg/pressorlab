// Risks that become events. Deterministic: the same dose held the same time does the same thing.

import { describe, expect, it } from 'vitest';
import { EVENTS, NORMAL } from '../src/engine/config';
import { advance, atrialFillingShare, evaluate, initialState, noInfusions, settle } from '../src/engine/simulate';
import { scenarioById } from '../src/engine/scenarios';
import type { DrugId } from '../src/engine/types';

function hold(scenarioId: string, drug: DrugId, dose: number, minutes: number) {
  const p = scenarioById.get(scenarioId)!.params;
  const inf = noInfusions();
  inf[drug] = { on: true, dose };
  const state = advance(p, initialState(p), inf, minutes * 60);
  return { state, frame: evaluate(p, state) };
}

describe('consequence events', () => {
  it('leaves an untreated patient in sinus rhythm with nothing recorded', () => {
    const s = settle(NORMAL, noInfusions(), 90);
    expect(s.state.rhythm).toBe('sinus');
    expect(s.state.events).toHaveLength(0);
    expect(s.state.gutIschaemia).toBe(0);
  });

  it('shows ectopy before it shows a rhythm change', () => {
    const early = hold('septic', 'epinephrine', 0.5, 3);
    expect(early.state.rhythm).toBe('ectopy');
    expect(early.state.events.map((e) => e.text)).toContain('Frequent ventricular ectopy');
    expect(early.state.events.map((e) => e.text)).not.toContain('Atrial fibrillation');
  });

  it('converts to fibrillation only after the index has been held, and charges for it', () => {
    const justBefore = hold('septic', 'epinephrine', 0.5, EVENTS.fibrillationHoldMin.value - 2);
    const after = hold('septic', 'epinephrine', 0.5, EVENTS.fibrillationHoldMin.value + 10);
    expect(justBefore.state.rhythm).not.toBe('fibrillation');
    expect(after.state.rhythm).toBe('fibrillation');
    // The cost is in the filling, so the stroke volume and the output have to fall for it.
    expect(after.frame.haemo.strokeVolume).toBeLessThan(justBefore.frame.haemo.strokeVolume);
    expect(after.frame.haemo.wedge).toBeGreaterThan(justBefore.frame.haemo.wedge);
    const event = after.state.events.find((e) => e.text === 'Atrial fibrillation');
    expect(event?.consequence).toMatch(/filling/);
  });

  it('does not convert a patient whose heart is not being driven', () => {
    const neAtTheTop = hold('septic', 'norepinephrine', 2, 120);
    expect(neAtTheTop.state.rhythm).toBe('sinus');
  });

  it('declares digital ischaemia before mesenteric, and the gut keeps producing lactate', () => {
    const p = scenarioById.get('septic')!.params;
    const inf = noInfusions();
    inf.phenylephrine = { on: true, dose: 400 };
    const during = advance(p, initialState(p), inf, 60 * 60);
    const texts = during.events.map((e) => e.text);
    expect(texts).toContain('Digital ischaemia');
    expect(texts).toContain('Mesenteric ischaemia');
    expect(texts.indexOf('Digital ischaemia')).toBeLessThan(texts.indexOf('Mesenteric ischaemia'));
    expect(during.gutIschaemia).toBeGreaterThan(0);

    // Turn it off: the index collapses, and the gut is still ischaemic an hour later.
    const after = advance(p, during, noInfusions(), 60 * 60);
    expect(evaluate(p, after).ischaemiaRisk).toBeLessThan(evaluate(p, during).ischaemiaRisk);
    expect(after.gutIschaemia).toBeGreaterThan(0);
  });

  it('is deterministic: the same run twice gives the same events', () => {
    const a = hold('septic', 'epinephrine', 0.5, 25);
    const b = hold('septic', 'epinephrine', 0.5, 25);
    expect(JSON.stringify(a.state.events)).toBe(JSON.stringify(b.state.events));
  });
});

// What atrial contraction is worth, and to whom.
//
// The note on this constant said the loss is "commonly quoted as 15-30% and largest in a stiff
// ventricle", and the model then took a flat 15% from everyone. Two things were wrong with that.
// The flat fraction described a dependence the engine did not have, and 15% is the bottom of the
// quoted range where the measurement in normal subjects is higher.
//
// Prioli and colleagues built left atrial volume curves from Doppler and two-dimensional
// echocardiography and reported the atrial pump as a share of ventricular filling volume: 26% in
// normal subjects, 38% in patients with an impaired-relaxation filling pattern, and 19% in
// restrictive physiology, where the atrium has run out of preload reserve. The first two numbers
// are what these tests hold. The third is the reason for the cap, and is noted but not modelled.
describe('losing atrial contraction costs a stiff ventricle more than a compliant one', () => {
  const lossIn = (lvStiffness: number) => {
    const p = { ...NORMAL, lvStiffness };
    const base = settle(p);
    const fibrillating = evaluate(p, { ...base.state, rhythm: 'fibrillation' });
    return 1 - fibrillating.haemo.lvEdv / base.frame.haemo.lvEdv;
  };

  // Two different quantities, and it is worth keeping them apart. Prioli measured the volume
  // entering the ventricle during atrial systole as a share of that beat's filling. That is the
  // share the coupling below supplies, so it is the one checked against the measurement. What the
  // monitor then shows is smaller, because a closed circulation raises its filling pressure in
  // partial compensation, so the settled figures are checked for direction and ordering only.
  it('supplies the measured share of filling in a ventricle of normal stiffness', () => {
    expect(atrialFillingShare(1)).toBeCloseTo(0.26, 3);
  });

  it('supplies the measured share in a stiff one', () => {
    expect(atrialFillingShare(2)).toBeCloseTo(0.38, 3);
    expect(atrialFillingShare(1.5)).toBeGreaterThan(atrialFillingShare(1));
    expect(atrialFillingShare(1.5)).toBeLessThan(atrialFillingShare(2));
  });

  it('stops there, because the atrium runs out of preload reserve too', () => {
    // Prioli's restrictive group gave back only 19%, below even the normal subjects: past some
    // stiffness the atrium cannot fill against the ventricle either. The model does not reproduce
    // that reversal. It caps instead, which is the conservative half of it.
    expect(atrialFillingShare(6)).toBeCloseTo(0.38, 3);
    expect(atrialFillingShare(40)).toBeCloseTo(0.38, 3);
  });

  it('never supplies a share outside nothing to everything, at any stiffness', () => {
    for (const stiffness of [0.1, 0.5, 1, 1.4, 3, 12, 100]) {
      expect(atrialFillingShare(stiffness), `stiffness ${stiffness}`).toBeGreaterThan(0);
      expect(atrialFillingShare(stiffness), `stiffness ${stiffness}`).toBeLessThan(1);
    }
  });

  it('costs a stiff ventricle more filling than a compliant one on the monitor as well', () => {
    expect(lossIn(2.2)).toBeGreaterThan(lossIn(1));
  });

  it('costs a stiff ventricle more stroke volume, not just more filling', () => {
    const svLoss = (lvStiffness: number) => {
      const p = { ...NORMAL, lvStiffness };
      const base = settle(p);
      const fib = evaluate(p, { ...base.state, rhythm: 'fibrillation' });
      return 1 - fib.haemo.strokeVolume / base.frame.haemo.strokeVolume;
    };
    expect(svLoss(2.2)).toBeGreaterThan(svLoss(1));
  });
});
