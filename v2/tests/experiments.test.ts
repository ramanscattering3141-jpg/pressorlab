// The physiology laboratory's experiments each carry a claim about what will happen. The engine is
// the authority; these tests hold the captions to it. If an engine change makes a caption false,
// the caption is what has to change, not the test.

import { describe, expect, it } from 'vitest';
import { NORMAL } from '../src/engine/config';
import { EXPERIMENTS } from '../src/content/experiments';
import { settle } from '../src/engine/simulate';
import type { PatientParams } from '../src/engine/types';

const base = settle(NORMAL).frame.haemo;

function run(title: string) {
  const e = EXPERIMENTS.find((x) => x.title === title);
  if (!e) throw new Error(`no experiment called ${title}`);
  return settle({ ...NORMAL, ...e.patch } as PatientParams).frame;
}

describe('the physiology laboratory experiments do what they say', () => {
  it('bleeding defends the pressure, not the flow', () => {
    const a = run('Bleed 1.5 litres').haemo;
    expect(a.pmsf).toBeLessThan(base.pmsf);
    const mapFall = (base.map - a.map) / base.map;
    const coFall = (base.cardiacOutput - a.cardiacOutput) / base.cardiacOutput;
    expect(coFall).toBeGreaterThan(0);
    expect(mapFall).toBeLessThan(coFall);
  });

  it('venodilation drops the filling pressure and the venous return with it', () => {
    const a = run('Venodilate without changing volume').haemo;
    expect(a.pmsf).toBeLessThan(base.pmsf);
    expect(a.cardiacOutput).toBeLessThan(base.cardiacOutput);
  });

  it('halving contractility drops stroke volume and raises the wedge', () => {
    const a = run('Halve left ventricular contractility').haemo;
    expect(a.strokeVolume).toBeLessThan(base.strokeVolume);
    expect(a.lvEdv).toBeGreaterThan(base.lvEdv);
    expect(a.wedge).toBeGreaterThan(base.wedge);
  });

  it('tripling pulmonary resistance starves the left ventricle and backs up the right', () => {
    const a = run('Triple pulmonary vascular resistance').haemo;
    expect(a.cardiacOutput).toBeLessThan(base.cardiacOutput);
    expect(a.cvp).toBeGreaterThan(base.cvp);
    expect(a.lvEdv).toBeLessThan(base.lvEdv);
  });

  it('vasodilatory shock raises the flow without raising the pressure', () => {
    const a = run('Vasodilatory shock').haemo;
    expect(a.svr).toBeLessThan(base.svr);
    expect(a.cardiacOutput).toBeGreaterThan(base.cardiacOutput);
    expect(a.map).toBeLessThan(base.map);
  });

  it('switching the baroreflex off leaves the intrinsic rate alone', () => {
    const a = run('Switch the baroreflex off').haemo;
    expect(Math.abs(a.heartRate - NORMAL.intrinsicHeartRate)).toBeLessThan(0.5);
  });
});
