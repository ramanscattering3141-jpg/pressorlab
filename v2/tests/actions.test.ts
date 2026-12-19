// Fluid, blood and a diuretic, given over time.
//
// These assert the lessons the actions exist to teach, not particular numbers: blood corrects
// anaemia and crystalloid does not, crystalloid leaks back out, and a diuretic needs a perfused
// kidney before it does anything at all.

import { describe, expect, it } from 'vitest';
import {
  advance,
  diureticShape,
  effectiveHaemoglobin,
  evaluate,
  noInfusions,
  renalResponse,
  settle,
  totalVolumeMl,
} from '../src/engine/simulate';
import { scenarioById } from '../src/engine/scenarios';
import { FLUID } from '../src/engine/config';
import type { PatientParams, SimState, TimedAction } from '../src/engine/types';

function give(state: SimState, a: Omit<TimedAction, 'id'>): SimState {
  return { ...state, actions: [...state.actions, { ...a, id: state.actions.length + 1 }] };
}

const crystalloid = (ml: number, overMin: number): Omit<TimedAction, 'id'> => ({
  kind: 'crystalloid',
  remainingMl: ml,
  mlPerMin: ml / overMin,
  doseMg: 0,
  givenAtT: 0,
});

const blood = (units: number, overMin: number): Omit<TimedAction, 'id'> => ({
  kind: 'blood',
  remainingMl: units * FLUID.unitVolumeMl.value,
  mlPerMin: (units * FLUID.unitVolumeMl.value) / overMin,
  doseMg: 0,
  givenAtT: 0,
});

const diuretic = (mg: number, atT: number): Omit<TimedAction, 'id'> => ({
  kind: 'diuretic',
  remainingMl: 0,
  mlPerMin: 0,
  doseMg: mg,
  givenAtT: atT,
});

function run(p: PatientParams, state: SimState, minutes: number) {
  const s = advance(p, state, noInfusions(), minutes * 60);
  return { state: s, frame: evaluate(p, s) };
}

describe('timed volume actions', () => {
  const haemorrhage = scenarioById.get('haemorrhage')!;
  const base = settle(haemorrhage.params, noInfusions(), 15);

  it('does nothing at all when nothing has been given', () => {
    const after = run(haemorrhage.params, base.state, 60);
    expect(after.state.volumeDeltaMl).toBe(0);
    expect(after.state.actions).toHaveLength(0);
  });

  it('transfusion raises both the pressure and the haemoglobin', () => {
    const after = run(haemorrhage.params, give(base.state, blood(2, 40)), 60);
    expect(after.frame.haemo.map).toBeGreaterThan(base.frame.haemo.map + 3);
    expect(effectiveHaemoglobin(haemorrhage.params, after.state)).toBeGreaterThan(
      haemorrhage.params.haemoglobin + 10,
    );
    expect(after.frame.haemo.do2).toBeGreaterThan(base.frame.haemo.do2);
  });

  it('crystalloid raises the pressure and lowers the haemoglobin', () => {
    const after = run(haemorrhage.params, give(base.state, crystalloid(1000, 20)), 25);
    expect(after.frame.haemo.map).toBeGreaterThan(base.frame.haemo.map);
    expect(effectiveHaemoglobin(haemorrhage.params, after.state)).toBeLessThan(haemorrhage.params.haemoglobin);
  });

  it('gives back most of the crystalloid over the hour that follows', () => {
    const immediately = run(haemorrhage.params, give(base.state, crystalloid(1000, 20)), 20);
    const later = run(haemorrhage.params, immediately.state, 90);
    expect(immediately.state.volumeDeltaMl).toBeGreaterThan(750);
    expect(later.state.volumeDeltaMl).toBeLessThan(immediately.state.volumeDeltaMl * 0.5);
    // What is left is the retained share, give or take the numerical step.
    // What is left is on its way to the retained share, which it approaches asymptotically.
    expect(later.state.volumeDeltaMl).toBeGreaterThan(1000 * FLUID.crystalloidRetention.value);
    expect(later.state.volumeDeltaMl).toBeLessThan(1000 * FLUID.crystalloidRetention.value * 1.2);
    expect(later.frame.haemo.map).toBeLessThan(immediately.frame.haemo.map);
  });

  it('keeps transfused volume where crystalloid leaks away', () => {
    const transfused = run(haemorrhage.params, give(base.state, blood(2, 40)), 150);
    expect(transfused.state.volumeDeltaMl).toBeCloseTo(2 * FLUID.unitVolumeMl.value, -1);
  });

  it('gives no diuresis at all below the renal perfusion floor', () => {
    expect(renalResponse(FLUID.renalPerfusionFloor.value)).toBe(0);
    expect(renalResponse(FLUID.renalPerfusionFloor.value - 20)).toBe(0);
    expect(renalResponse(FLUID.renalPerfusionRef.value)).toBe(1);
    expect(renalResponse((FLUID.renalPerfusionFloor.value + FLUID.renalPerfusionRef.value) / 2)).toBeCloseTo(0.5, 6);
  });

  it('a diuretic does less to a kidney that is less perfused', () => {
    const cardiogenic = scenarioById.get('cardiogenic')!;
    const congested = settle(cardiogenic.params, noInfusions(), 15);
    const poor = run(cardiogenic.params, give(congested.state, diuretic(40, congested.state.t)), 120);
    const loaded = run(haemorrhage.params, give(base.state, crystalloid(3000, 30)), 35);
    const good = run(haemorrhage.params, give(loaded.state, diuretic(40, loaded.state.t)), 120);
    const passedPoor = congested.state.volumeDeltaMl - poor.state.volumeDeltaMl;
    const passedGood = loaded.state.volumeDeltaMl - good.state.volumeDeltaMl;
    expect(passedPoor).toBeGreaterThan(0);
    expect(passedGood).toBeGreaterThan(passedPoor * 1.5);
  });

  it('a diuretic offloads a perfused patient and lowers the filling pressure', () => {
    const p = scenarioById.get('haemorrhage')!.params;
    const loaded = run(p, give(base.state, crystalloid(3000, 30)), 35);
    expect(loaded.frame.haemo.map - loaded.frame.haemo.cvp).toBeGreaterThan(FLUID.renalPerfusionFloor.value);
    const after = run(p, give(loaded.state, diuretic(40, loaded.state.t)), 120);
    expect(after.state.volumeDeltaMl).toBeLessThan(loaded.state.volumeDeltaMl);
    expect(after.frame.haemo.wedge).toBeLessThan(loaded.frame.haemo.wedge);
    expect(totalVolumeMl(p, after.state)).toBeLessThan(totalVolumeMl(p, loaded.state));
  });

  it('peaks where an intravenous loop diuretic is said to peak', () => {
    expect(diureticShape(0)).toBe(0);
    const samples = Array.from({ length: 180 }, (_, i) => diureticShape(i));
    const peak = samples.indexOf(Math.max(...samples));
    expect(peak).toBeGreaterThan(10);
    expect(peak).toBeLessThan(45);
    expect(diureticShape(180)).toBeLessThan(0.1);
  });
});
