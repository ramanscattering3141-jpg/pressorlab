// Dose units: how a dose is displayed and entered, and nothing else.
//
// The engine keeps working in each drug's own unit. Infusion.dose does not change meaning here,
// and switching the preference must not move a single simulated number — v2/tests/units.test.ts
// asserts exactly that.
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
  if (unit === 'units/min') return value.toFixed(3);
  if (unit === 'mcg/min') return value.toFixed(value < 10 ? 1 : 0);
  return value < 1 ? value.toFixed(3) : value.toFixed(2);
}

/**
 * The same delivered dose, written both ways.
 *
 * Only the weight-based drugs have two forms. Vasopressin is units/min and phenylephrine is
 * mcg/min in both modes, because that is how they are given; pretending otherwise to make the
 * toggle look consistent would teach a convention that does not exist.
 */
export function doseReadout(drug: Drug, dose: number, weightKg: number, pref: DoseUnitPreference): DoseReadout {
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
  if (drug.doseUnit !== 'mcg/kg/min') return entered;
  return pref === 'per-kg-min' ? entered : entered / Math.max(1, weightKg);
}

/** "8 mcg/min (0.1 mcg/kg/min)" — both units on one line, for the log and the debrief. */
export function doseLine(drug: Drug, dose: number, weightKg: number, pref: DoseUnitPreference): string {
  const r = doseReadout(drug, dose, weightKg, pref);
  const primary = `${r.primary.text} ${r.primary.unit}`;
  return r.secondary ? `${primary} (${r.secondary.text} ${r.secondary.unit})` : primary;
}
