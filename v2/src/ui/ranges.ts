// Three treatments for three kinds of number (brief section 4).
//
// A single "ideal range" is wrong for about half of what this monitor shows, and a naive range
// would actively mis-teach. So each parameter is declared as one of:
//
//   reference  what a healthy adult sits at. HR, SV, CO/CI, SvO₂, lactate.
//   target     what you are titrating to in THIS patient. MAP, and CI or SvO₂ where the case sets one.
//   context    no target exists at all. CVP, PAOP, SVR, PVR, Ea/Ees.
//
// The third is the one that matters. A CVP of 13 is alarming in sepsis and expected in a pulmonary
// embolus; SVR is derived from the other numbers and giving it a target invites titrating to it.
// Those are shown against the patient's own starting value and the trend, not against a population.

export type RangeKind = 'reference' | 'target' | 'context';

export interface ParameterSpec {
  key: string;
  label: string;
  unit: string;
  kind: RangeKind;
  /** Reference band, where one exists. */
  low?: number;
  high?: number;
  /** One line, shown on tap, saying why this parameter has a target, a range, or neither. */
  why: string;
  /** For derived numbers: the arithmetic, so it is never mistaken for a measurement. */
  derivation?: string;
}

export const PARAMETERS: Record<string, ParameterSpec> = {
  heartRate: {
    key: 'heartRate',
    label: 'HR',
    unit: '/min',
    kind: 'reference',
    low: 60,
    high: 100,
    why: 'A reference range: this is what a resting adult sits at. It is not a target — the rate a shocked patient needs is whatever supports their output, and slowing a compensatory tachycardia is not an achievement.',
  },
  map: {
    key: 'map',
    label: 'MAP',
    unit: 'mmHg',
    kind: 'target',
    why: 'The target is set by the case, not by the monitor. 65 mmHg is the usual starting point in septic shock; a patient with a failing right ventricle may need more to perfuse the right coronary, and a chronically hypertensive patient may need more to perfuse a kidney.',
  },
  cardiacOutput: {
    key: 'cardiacOutput',
    label: 'CO',
    unit: 'L/min',
    kind: 'reference',
    low: 4,
    high: 8,
    why: 'A reference range for a resting adult. Whether a given output is enough is a question about this patient\u2019s oxygen consumption, which is why it is read with SvO₂ and lactate.',
  },
  cardiacIndex: {
    key: 'cardiacIndex',
    label: 'CI',
    unit: 'L/min/m²',
    kind: 'reference',
    low: 2.5,
    high: 4,
    why: 'Cardiac output scaled to body surface area, so that outputs can be compared between patients of different sizes.',
  },
  strokeVolume: {
    key: 'strokeVolume',
    label: 'SV',
    unit: 'mL',
    kind: 'reference',
    low: 60,
    high: 100,
    why: 'A reference range. A fall in stroke volume does not say whether preload, contractility, afterload or filling time changed — that is what the physiology drawer is for.',
  },
  svr: {
    key: 'svr',
    label: 'SVR',
    unit: 'dyn·s·cm⁻⁵',
    kind: 'context',
    why: 'No target exists. This number is calculated from the three beside it, so any error in cardiac output goes straight into it, and a reflex change in tone can hide a drug\u2019s direct effect. Treating it as a target invites titrating to a number nobody measured.',
    derivation: 'SVR = (MAP − CVP) ÷ CO × 80',
  },
  pvr: {
    key: 'pvr',
    label: 'PVR',
    unit: 'dyn·s·cm⁻⁵',
    kind: 'context',
    why: 'Derived like SVR, and with the same caution. What matters in right ventricular failure is the direction it moves when you give a drug, not where it sits.',
    derivation: 'PVR = (mPAP − PAOP) ÷ CO × 80',
  },
  cvp: {
    key: 'cvp',
    label: 'CVP',
    unit: 'mmHg',
    kind: 'context',
    why: 'No target, and not a volume. It is where the venous return curve crosses the cardiac function curve, so a high CVP can mean a full patient or a failing right ventricle. Read the trend and this patient\u2019s own starting value, not a population range.',
  },
  wedge: {
    key: 'wedge',
    label: 'PAOP',
    unit: 'mmHg',
    kind: 'context',
    why: 'No target. A stiff ventricle gives a high filling pressure at a normal volume, so pressure and volume part company whenever compliance changes. What it is good for is watching which way it moves when you give a drug.',
  },
  svo2: {
    key: 'svo2',
    label: 'SvO₂',
    unit: '%',
    kind: 'reference',
    low: 65,
    high: 75,
    why: 'A reference range, with a caveat that matters in sepsis: a normal SvO₂ there can mean failed extraction rather than adequate flow, so it is not monotonic in the way it is in cardiogenic shock.',
  },
  lactate: {
    key: 'lactate',
    label: 'Lactate',
    unit: 'mmol/L',
    kind: 'reference',
    low: 0,
    high: 2,
    why: 'A reference range. Three different things raise it in this model — delivery below the critical threshold, regional hypoperfusion, and β₂-driven aerobic glycolysis — and only two of them are fixed by more flow.',
  },
  sao2: {
    key: 'sao2',
    label: 'SpO₂',
    unit: '%',
    kind: 'reference',
    low: 94,
    high: 100,
    why: 'Arterial saturation after any shunt the model is producing. In this simulator it falls because the lung is flooding, not because of anything to do with the airway: ventilation is not modelled.',
  },
  coupling: {
    key: 'coupling',
    label: 'Ea/Ees',
    unit: '',
    kind: 'context',
    why: 'Ventriculo-arterial coupling. There is no target: around 1.0 is the most efficient transfer of work, and above about 1.5 the ventricle is afterload-mismatched, but the number is a description of the match, not something to titrate.',
    derivation: 'Ea/Ees = arterial elastance ÷ end-systolic elastance',
  },
};

/** Where a value sits inside its reference band, 0–1, for the range bar. */
export function positionInRange(spec: ParameterSpec, value: number): number | null {
  if (spec.low === undefined || spec.high === undefined) return null;
  const span = spec.high - spec.low;
  if (span <= 0) return null;
  // The bar shows half a band either side, so a value well outside still has somewhere to sit.
  const lo = spec.low - span / 2;
  const hi = spec.high + span / 2;
  return Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
}

/** Where the reference band itself sits on that bar. */
export function bandExtent(spec: ParameterSpec): { from: number; to: number } | null {
  if (spec.low === undefined || spec.high === undefined) return null;
  return { from: 0.25, to: 0.75 };
}
