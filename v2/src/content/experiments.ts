// The physiology laboratory's experiments: a patch to the patient, and the claim made about what
// the patch does. The claims are checked against the engine in tests/experiments.test.ts, so an
// experiment whose caption stops being true fails the suite rather than teaching the wrong lesson.

import { NORMAL } from '../engine/config';
import type { PatientParams } from '../engine/types';

export interface Experiment {
  title: string;
  note: string;
  patch: Partial<PatientParams>;
}

export const EXPERIMENTS: Experiment[] = [

  {
    title: 'Bleed 1.5 litres',
    note: 'Watch the filling pressure fall before the arterial pressure does: the reflex defends the pressure, not the flow.',
    patch: { bloodVolumeL: NORMAL.bloodVolumeL - 1.5, haemoglobin: 95 },
  },
  {
    title: 'Venodilate without changing volume',
    note: 'The same blood is in the circulation, but more of it is unstressed, so mean systemic filling pressure falls and venous return falls with it.',
    patch: { venousCapacitance: 1.3 },
  },
  {
    title: 'Halve left ventricular contractility',
    note: 'Stroke volume falls, the ventricle operates further up its filling curve, and the wedge pressure rises.',
    patch: { lvContractility: NORMAL.lvContractility / 2 },
  },
  {
    title: 'Triple pulmonary vascular resistance',
    note: 'The right ventricle is afterload-sensitive: output falls, right atrial pressure rises, and the left ventricle is starved of preload.',
    patch: { pulmonaryTone: 3 },
  },
  {
    title: 'Vasodilatory shock',
    note: 'Arterial tone at 0.45. Cardiac output rises, but the pressure does not, because pressure is flow times resistance.',
    patch: { arterialTone: 0.45, venousCapacitance: 1.2 },
  },
  {
    title: 'Switch the baroreflex off',
    note: 'Useful when you want to see a drug\u2019s direct effect without the compensation that normally hides half of it.',
    patch: { baroreflexGain: 0 },
  },
];

