// The patient's own physiology. These are the independent variables of the model: the drugs act by
// changing them, and here you can change them directly to see what a drug would have to do.

import { Slider } from './kit';
import { useSim } from '../store';
import type { PatientParams } from '../engine/types';

export interface Control {
  key: keyof PatientParams;
  label: string;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  hint: string;
}

/**
 * Exported so that anywhere else that edits the patient — the comparison page, for one — uses the
 * same labels, limits, steps and units as the physiology laboratory. One description of a
 * parameter, not two that can drift.
 */
export const GROUPS: Array<{ title: string; note: string; controls: Control[] }> = [
  {
    title: 'Filling the circulation',
    note: 'Together these set the mean systemic filling pressure, which is the upstream pressure for venous return.',
    controls: [
      {
        key: 'bloodVolumeL',
        label: 'Blood volume',
        min: 2.5,
        max: 7.5,
        step: 0.1,
        format: (v) => `${v.toFixed(1)} L`,
        hint: 'Total circulating volume. Haemorrhage and over-resuscitation both live on this slider.',
      },
      {
        key: 'venousCapacitance',
        label: 'Venous capacitance',
        min: 0.75,
        max: 1.5,
        step: 0.01,
        format: (v) => `×${v.toFixed(2)}`,
        hint: 'How much of the blood volume sits unstressed in the veins. Above 1 is venodilated: the same blood volume generates less filling pressure.',
      },
    ],
  },
  {
    title: 'The pump',
    note: 'The two ventricles are modelled separately, each with its own contractility and its own afterload.',
    controls: [
      {
        key: 'lvContractility',
        label: 'LV contractility (Ees)',
        min: 0.4,
        max: 4,
        step: 0.05,
        format: (v) => `${v.toFixed(2)} mmHg/mL`,
        hint: 'End-systolic elastance: the slope of the end-systolic pressure–volume relationship.',
      },
      {
        key: 'rvContractility',
        label: 'RV contractility (Ees)',
        min: 0.1,
        max: 1.2,
        step: 0.02,
        format: (v) => `${v.toFixed(2)} mmHg/mL`,
        hint: 'The right ventricle is a thin-walled volume pump: small changes here matter when pulmonary resistance is high.',
      },
      {
        key: 'lvStiffness',
        label: 'LV diastolic stiffness',
        min: 0.6,
        max: 2.5,
        step: 0.05,
        format: (v) => `×${v.toFixed(2)}`,
        hint: 'Scales the passive filling curve. A stiff ventricle needs a higher filling pressure for the same end-diastolic volume.',
      },
      {
        key: 'intrinsicHeartRate',
        label: 'Intrinsic heart rate',
        min: 40,
        max: 150,
        step: 1,
        format: (v) => `${v.toFixed(0)} /min`,
        hint: 'The rate before reflexes and drugs. The displayed heart rate is this rate after both.',
      },
    ],
  },
  {
    title: 'Resistances and reflexes',
    note: '',
    controls: [
      {
        key: 'arterialTone',
        label: 'Systemic arterial tone',
        min: 0.3,
        max: 2,
        step: 0.01,
        format: (v) => `×${v.toFixed(2)}`,
        hint: 'Multiplies the reference systemic resistance. Vasodilatory shock lives at the low end.',
      },
      {
        key: 'pulmonaryTone',
        // The ceiling was 4 until the acute pulmonary embolism case arrived needing 5.8, and a
        // slider cannot be allowed to under-report the patient it is describing: clamped at 4 it
        // read "×4" while the circulation was running at 5.8, and nudging it would have silently
        // made the patient better. Acute cor pulmonale from a large central clot is a real state
        // and the control should be able to reach it. A test holds every scenario inside the range
        // of every control, so the next case that needs more fails rather than misreports.
        label: 'Pulmonary vascular tone',
        min: 0.4,
        max: 6,
        step: 0.05,
        format: (v) => `×${v.toFixed(2)}`,
        hint: 'Multiplies the reference pulmonary resistance: the right ventricle feels this directly.',
      },
      {
        key: 'baroreflexGain',
        label: 'Baroreflex gain',
        min: 0,
        max: 1.2,
        step: 0.05,
        format: (v) => `×${v.toFixed(2)}`,
        hint: 'How strongly the patient compensates for a pressure error. Set it to zero to separate a drug\u2019s direct effects from the reflex response.',
      },
    ],
  },
  {
    title: 'Oxygen and metabolism',
    note: '',
    controls: [
      {
        key: 'haemoglobin',
        label: 'Haemoglobin',
        min: 40,
        max: 170,
        step: 1,
        format: (v) => `${v.toFixed(0)} g/L`,
        hint: 'Oxygen delivery is content × flow: anaemia lowers delivery at any cardiac output.',
      },
      {
        key: 'sao2',
        label: 'Arterial saturation',
        min: 0.7,
        max: 1,
        step: 0.01,
        format: (v) => `${(v * 100).toFixed(0)} %`,
        hint: '',
      },
      {
        key: 'vo2',
        label: 'Oxygen consumption',
        min: 150,
        max: 500,
        step: 5,
        format: (v) => `${v.toFixed(0)} mL/min`,
        hint: 'Fever, agitation and work of breathing raise this; sedation and cooling lower it.',
      },
      {
        key: 'lactateProduction',
        label: 'Non-hypoxic lactate production',
        min: 0,
        max: 4,
        step: 0.1,
        format: (v) => `${v.toFixed(1)} mmol/min`,
        hint: 'Lactate that is not explained by oxygen delivery: adrenergic stress, liver dysfunction, sepsis itself.',
      },
      {
        key: 'lactateClearance',
        label: 'Lactate clearance',
        min: 0.2,
        max: 1.4,
        step: 0.05,
        format: (v) => `×${v.toFixed(2)}`,
        hint: 'Mostly hepatic. Shock lowers it, which is part of why lactate falls slowly.',
      },
    ],
  },
  {
    // These two were under "Oxygen and metabolism", which is where they ended up rather than where
    // they belong: neither carries oxygen or burns it. What they have in common is that they decide
    // how much drug a given infusion puts into this patient — one at the pump, one at the kidney —
    // and nothing else in the model reads them.
    title: 'Dose and clearance',
    note: '',
    controls: [
      {
        key: 'weightKg',
        label: 'Body weight',
        min: 40,
        max: 150,
        step: 1,
        format: (v) => `${v.toFixed(0)} kg`,
        hint: 'Changes the weight-based doses: the same mL/h delivers a different mcg/kg/min.',
      },
      {
        key: 'creatinineClearance',
        label: 'Creatinine clearance',
        min: 10,
        max: 140,
        step: 5,
        format: (v) => `${v.toFixed(0)} mL/min`,
        hint: 'Scales both the plasma time constant and the level a constant infusion settles at, for the renally cleared drugs — milrinone above all, which is 85 per cent renally cleared. At a quarter of normal clearance the same infusion ends up with over three times the drug on board.',
      },
    ],
  },
];

export function PhysioPanel(props: { only?: Array<keyof PatientParams> }) {
  const sim = useSim();
  const groups = props.only
    ? GROUPS.map((g) => ({ ...g, controls: g.controls.filter((c) => props.only!.includes(c.key)) })).filter(
        (g) => g.controls.length,
      )
    : GROUPS;
  return (
    <div class="stack" style="gap:10px">
      {groups.map((g) => (
        <div key={g.title}>
          <div class="card-title" style="margin-bottom:2px">
            {g.title}
          </div>
          {g.note && <p class="tiny muted" style="margin-bottom:4px">{g.note}</p>}
          {g.controls.map((c) => (
            <Slider
              key={c.key}
              label={c.label}
              hint={c.hint}
              min={c.min}
              max={c.max}
              step={c.step}
              value={sim.patient[c.key] as number}
              format={c.format}
              onInput={(v) => sim.setPatient({ [c.key]: v })}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
