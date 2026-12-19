// Risks that become events. Deterministic: the same dose held the same time does the same thing.

import { describe, expect, it } from 'vitest';
import { EVENTS, NORMAL } from '../src/engine/config';
import { advance, evaluate, initialState, noInfusions, settle } from '../src/engine/simulate';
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
