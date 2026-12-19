// Dose units: how a dose is displayed and entered, and nothing else.
//
// The engine keeps working in each drug's own unit. Infusion.dose does not change meaning here,
// and switching the preference must not move a single simulated number — v2/tests/units.test.ts
// asserts exactly that.
//
// Vasopressin is the exception to the preference: it is charted in units per hour, because that is
// the number on the pump and on the order, so it is shown in units/h whichever preference is set,
// with units/min underneath because that is the unit every trial reports.
//
// The default is mcg/min, which is how most Canadian intensive care units chart a vasopressor.
// Weight-based dosing is a preference, not the law, and a learner should be able to read both
// without an interaction: converting between them in your head is precisely the error this tool
// exists to inoculate against. So the other unit is a second line, not a tooltip, and the pump
// rate in mL/h sits beside both, because the rate is what is actually programmed into the pump.

import { useEffect, useState } from 'preact/hooks';
import type { Drug } from '../engine/pharmacology';

export type DoseUnitPreference = 'per-min' | 'per-kg-min';

const KEY = 'pressorlab-v2-dose-units';

function initial(): DoseUnitPreference {
  try {
    return window.localStorage.getItem(KEY) === 'per-kg-min' ? 'per-kg-min' : 'per-min';
  } catch {
    return 'per-min';
  }
}

let current: DoseUnitPreference = initial();
const listeners = new Set<(p: DoseUnitPreference) => void>();

export function getDoseUnits(): DoseUnitPreference {
  return current;
}

export function setDoseUnits(p: DoseUnitPreference) {
  current = p;
  try {
    window.localStorage.setItem(KEY, p);
  } catch {
    // Storage off; the preference lasts for this session.
  }
  for (const l of listeners) l(current);
}

export function useDoseUnits(): DoseUnitPreference {
  const [p, setP] = useState<DoseUnitPreference>(getDoseUnits);
  useEffect(() => {
    listeners.add(setP);
    return () => void listeners.delete(setP);
  }, []);
  return p;
}

export interface DoseReadout {
  /** The dose in the preferred unit, formatted, with its unit. */
  primary: { value: number; text: string; unit: string };
  /** The same dose in the other unit. Null when the drug has only one. */
  secondary: { value: number; text: string; unit: string } | null;
}

function format(value: number, unit: string): string {
  if (unit === 'units/h') return value.toFixed(2);
  if (unit === 'units/min') return value.toFixed(3);
  if (unit === 'mcg/min') return value.toFixed(value < 10 ? 1 : 0);
  return value < 1 ? value.toFixed(3) : value.toFixed(2);
}

/**
 * The same delivered dose, written both ways.
 *
 * Two drugs are not weight-based. Phenylephrine is mcg/min in both modes, because that is how it is
 * given; pretending otherwise to make the toggle look consistent would teach a convention that does
 * not exist. Vasopressin the engine holds in units/min, the unit the trials report, but it is
 * charted and ordered in units per hour, so that is the figure the panel leads with.
 */
export function doseReadout(drug: Drug, dose: number, weightKg: number, pref: DoseUnitPreference): DoseReadout {
  if (drug.doseUnit === 'units/min') {
    return {
      primary: { value: dose * 60, text: format(dose * 60, 'units/h'), unit: 'units/h' },
      secondary: { value: dose, text: format(dose, 'units/min'), unit: 'units/min' },
    };
  }
  if (drug.doseUnit !== 'mcg/kg/min') {
    return { primary: { value: dose, text: format(dose, drug.doseUnit), unit: drug.doseUnit }, secondary: null };
  }
  const perKg = { value: dose, text: format(dose, 'mcg/kg/min'), unit: 'mcg/kg/min' };
  const perMin = { value: dose * weightKg, text: format(dose * weightKg, 'mcg/min'), unit: 'mcg/min' };
  return pref === 'per-kg-min'
    ? { primary: perKg, secondary: perMin }
    : { primary: perMin, secondary: perKg };
}

/** A dose typed in the preferred unit, converted back to what the engine wants. */
export function readoutToDose(drug: Drug, entered: number, weightKg: number, pref: DoseUnitPreference): number {
  if (drug.doseUnit === 'units/min') return entered / 60;
  if (drug.doseUnit !== 'mcg/kg/min') return entered;
  return pref === 'per-kg-min' ? entered : entered / Math.max(1, weightKg);
}

/** "8 mcg/min (0.1 mcg/kg/min)" — both units on one line, for the log and the debrief. */
export function doseLine(drug: Drug, dose: number, weightKg: number, pref: DoseUnitPreference): string {
  const r = doseReadout(drug, dose, weightKg, pref);
  const primary = `${r.primary.text} ${r.primary.unit}`;
  return r.secondary ? `${primary} (${r.secondary.text} ${r.secondary.unit})` : primary;
}

/** The unit a dose is typed in, for a label or an aria-label. */
export function displayUnit(drug: Drug, pref: DoseUnitPreference): string {
  return doseReadout(drug, drug.doseRange.typicalStart, 70, pref).primary.unit;
}

/**
 * A dose from the engine's unit into the one on screen, for a slider's bounds and step.
 *
 * Multiplying a step by a conversion factor leaves the usual binary-fraction debris (0.1 arrives as
 * 0.10000000000000002), which an input with step="0.10000000000000002" will reject. Six significant
 * figures is far finer than any dose anyone charts and rounds the debris away.
 */
export function toDisplayDose(drug: Drug, dose: number, weightKg: number, pref: DoseUnitPreference): number {
  const v = doseReadout(drug, dose, weightKg, pref).primary.value;
  return v === 0 ? 0 : Number(v.toPrecision(6));
}

/* ----------------------------------------------------------------- the dose slider
 *
 * The slider is not linear in dose, and it is the only control here that is not.
 *
 * A drug's ceiling is the top of its educational range, which for noradrenaline is 2 mcg/kg/min:
 * 160 mcg/min on an 80 kg patient. Almost every dose a learner wants to set is under 20. On a
 * linear track that is the first eighth of the slider, four pixels wide on a phone, and the
 * control is useless for exactly the doses the simulator is about. The track is square-law
 * instead: the position is the square root of the fraction of the ceiling, so the lower quarter of
 * the range gets the lower half of the travel. Nothing about the dose changes — the number under
 * the thumb is the same number the box takes, and the box is still there for anyone who wants to
 * type 137.
 */

/** Positions on the track. Fine enough that every drug's step is reachable. */
export const SLIDER_STEPS = 1000;

/** Where the thumb sits, 0 to SLIDER_STEPS, for a dose in display units. */
export function sliderPosition(displayDose: number, displayCeiling: number): number {
  if (!(displayCeiling > 0)) return 0;
  const fraction = Math.min(1, Math.max(0, displayDose / displayCeiling));
  return Math.round(Math.sqrt(fraction) * SLIDER_STEPS);
}

/** The dose in display units for a thumb position, rounded to the drug's step. */
export function sliderDose(position: number, displayCeiling: number, displayStep: number): number {
  const fraction = Math.min(1, Math.max(0, position / SLIDER_STEPS));
  const raw = fraction * fraction * displayCeiling;
  if (!(displayStep > 0)) return raw;
  const snapped = Math.round(raw / displayStep) * displayStep;
  return Number(Math.min(displayCeiling, snapped).toPrecision(6));
}
