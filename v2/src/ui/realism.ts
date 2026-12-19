// Two settings that make the simulation less tidy, and are off until asked for.
//
// Both are seeded, so neither makes the simulation unrepeatable: the same seed gives the same
// patient and the same readings. The seed is shown in the interface so that two people can compare
// the same patient.

import { useEffect, useState } from 'preact/hooks';

export interface RealismSettings {
  /** Readings wobble the way instruments wobble. Applied at the monitor, never in the engine. */
  measurementNoise: boolean;
  /** The scenario's parameters are drawn from around the case rather than being the case. */
  patientVariation: boolean;
  seed: number;
}

const KEY = 'pressorlab-v2-realism';
const DEFAULTS: RealismSettings = { measurementNoise: false, patientVariation: false, seed: 1 };

function initial(): RealismSettings {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<RealismSettings>;
    return {
      measurementNoise: parsed.measurementNoise === true,
      patientVariation: parsed.patientVariation === true,
      seed: typeof parsed.seed === 'number' && Number.isFinite(parsed.seed) ? parsed.seed : 1,
    };
  } catch {
    return DEFAULTS;
  }
}

let current = initial();
const listeners = new Set<(s: RealismSettings) => void>();

export function getRealism(): RealismSettings {
  return current;
}

export function setRealism(patch: Partial<RealismSettings>) {
  current = { ...current, ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage off; the setting lasts for this session.
  }
  for (const l of listeners) l(current);
}

export function useRealism(): RealismSettings {
  const [s, setS] = useState(getRealism);
  useEffect(() => {
    listeners.add(setS);
    return () => void listeners.delete(setS);
  }, []);
  return s;
}
