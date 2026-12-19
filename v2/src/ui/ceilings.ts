// Dose ceilings.
//
// Two ceilings are wanted: the maximum the target institution actually charts, which is what a
// learner should meet by default, and a wider range for teaching what happens past it.
//
// The wider range is the one already in config: each drug's `doseRange.max`, with its own note.
// The institutional ceiling is NOT here, because no institutional ceiling has been sourced yet.
// Taking one from a language model, or inferring it from what a drug monograph probably says,
// would put an authoritative-looking number in front of a resident. A wide range is obviously
// educational; a wrong narrow one looks like policy. So the machinery is here, the default is the
// institutional ceiling whenever one exists, and until the table below is filled in from the
// monographs and order sets of the named institutions — and signed off by the named clinical
// reviewer — every drug falls back to the educational range and says so in the interface.
//
// To add one: give the drug an entry with the maximum, the unit it is charted in, the document it
// came from and the date that document was read. Nothing else needs to change.

import { useEffect, useState } from 'preact/hooks';
import type { Drug } from '../engine/pharmacology';
import type { DrugId } from '../engine/types';

export interface InstitutionalCeiling {
  /** In the drug's own doseUnit, so it can be compared with a delivered dose directly. */
  max: number;
  /** The institution the figure belongs to. One institution's protocol is not universal. */
  institution: string;
  /** The document, edition and the date it was read. */
  source: string;
  /** The named clinical reviewer who signed this row off. */
  reviewedBy: string;
  reviewedOn: string;
}

/** Empty on purpose. See the note at the top of this file. */
export const INSTITUTIONAL_CEILINGS: Partial<Record<DrugId, InstitutionalCeiling>> = {};

export function institutionalCeiling(id: DrugId): InstitutionalCeiling | null {
  return INSTITUTIONAL_CEILINGS[id] ?? null;
}

/** The ceiling in force for a drug, given whether the extended range has been turned on. */
export function activeCeiling(drug: Drug, extended: boolean): number {
  const inst = institutionalCeiling(drug.id);
  if (!inst || extended) return drug.doseRange.max;
  return Math.min(inst.max, drug.doseRange.max);
}

/** True when this dose is above what the institution charts. Always false while none is recorded. */
export function aboveInstitutionalCeiling(drug: Drug, dose: number): boolean {
  const inst = institutionalCeiling(drug.id);
  return inst !== null && dose > inst.max + 1e-9;
}

// The extended-range preference, stored the same way as the dose-unit preference.

const KEY = 'pressorlab-v2-extended-range';
let current = (() => {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();
const listeners = new Set<(v: boolean) => void>();

export function getExtendedRange(): boolean {
  return current;
}

export function setExtendedRange(v: boolean) {
  current = v;
  try {
    window.localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    // Storage off; the preference lasts for this session.
  }
  for (const l of listeners) l(current);
}

export function useExtendedRange(): boolean {
  const [v, setV] = useState(getExtendedRange);
  useEffect(() => {
    listeners.add(setV);
    return () => void listeners.delete(setV);
  }, []);
  return v;
}
