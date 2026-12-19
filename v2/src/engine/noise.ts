// Measurement noise and between-patient variation. Both are off by default.
//
// The simulation stays deterministic: there are no dice anywhere. Both of these are seeded, so a
// given seed produces a given patient and a given set of readings, every run, and a learner can be
// told "seed 7" and see exactly what their colleague saw.
//
// Measurement noise is applied where measurement happens, at the monitor, and never inside the
// engine. The circulation is not noisy; the thermodilution curve and the arterial transducer are.
// That separation matters: it means a learner can turn the noise on to practise reading through it
// without the physiology underneath becoming unrepeatable.

import type { PatientParams } from './types';

/** A small, fast, seeded generator. Same seed, same sequence, in every browser. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Two independent standard normal deviates from two uniforms. */
function normal(r: () => number): number {
  const u = Math.max(1e-9, r());
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * How much each channel wobbles, as a coefficient of variation.
 *
 * These are assumptions about instruments, not about physiology. They are in the same spirit as
 * the config constants: a pulmonary artery thermodilution cardiac output is usually quoted as
 * reproducible to within about 10% over triplicate injections, an arterial line reads pressure far
 * more tightly than that, and a point-of-care lactate is somewhere between. None of these has been
 * taken from a specific instrument's specification, and a reading here should not be used to judge
 * whether a real change is real.
 */
export const CHANNEL_NOISE: Record<string, number> = {
  heartRate: 0.01,
  systolic: 0.02,
  diastolic: 0.02,
  map: 0.015,
  cardiacOutput: 0.1,
  strokeVolume: 0.1,
  cvp: 0.12,
  wedge: 0.12,
  sao2: 0.005,
  svo2: 0.02,
  lactate: 0.06,
};

/** How often a reading is redrawn, seconds. A monitor does not re-measure every frame. */
export const NOISE_INTERVAL = 4;

/**
 * A reading of a true value, as this channel's instrument would report it. Deterministic in the
 * seed, the channel and which four-second window the clock is in, so the number holds still long
 * enough to be read and then moves.
 */
export function reading(channel: string, trueValue: number, t: number, seed: number): number {
  const cv = CHANNEL_NOISE[channel];
  if (!cv) return trueValue;
  const bucket = Math.floor(t / NOISE_INTERVAL);
  let h = seed ^ (bucket * 2654435761);
  for (let i = 0; i < channel.length; i++) h = (h * 31 + channel.charCodeAt(i)) >>> 0;
  return trueValue * (1 + normal(rng(h)) * cv);
}

/**
 * A whole set of haemodynamics as the instruments would report them. Only channels with a figure
 * in CHANNEL_NOISE are touched; a derived number such as the coupling ratio is left as the model
 * has it, because adding noise to it on top of its inputs would overstate it.
 */
export function noisyHaemodynamics<T extends object>(h: T, t: number, seed: number): T {
  const out = { ...h };
  const record = out as unknown as Record<string, unknown>;
  for (const channel of Object.keys(CHANNEL_NOISE)) {
    const value = record[channel];
    if (typeof value !== 'number') continue;
    record[channel] = reading(channel, value, t, seed);
  }
  return out;
}

/**
 * The same illness in a different person.
 *
 * Every scenario is one set of parameters, which quietly teaches that septic shock looks like this.
 * Turning variation on draws a patient from around the scenario: the same diagnosis, a different
 * ventricle, a different volume, a different reflex. The spreads are assumptions, chosen wide
 * enough that the right answer sometimes changes and narrow enough that the diagnosis does not.
 */
export const PATIENT_SPREAD: Partial<Record<keyof PatientParams, number>> = {
  weightKg: 0.18,
  bloodVolumeL: 0.08,
  lvContractility: 0.2,
  rvContractility: 0.2,
  lvStiffness: 0.15,
  arterialTone: 0.12,
  venousCapacitance: 0.08,
  intrinsicHeartRate: 0.1,
  baroreflexGain: 0.25,
  vo2: 0.12,
  haemoglobin: 0.12,
  lactateClearance: 0.2,
};

export function varyPatient(p: PatientParams, seed: number): PatientParams {
  const r = rng(seed);
  const out = { ...p };
  for (const key of Object.keys(PATIENT_SPREAD) as Array<keyof PatientParams>) {
    const spread = PATIENT_SPREAD[key];
    if (spread === undefined) continue;
    const value = out[key];
    if (typeof value !== 'number') continue;
    // Clamped at two standard deviations so that no patient is impossible.
    const z = Math.max(-2, Math.min(2, normal(r)));
    (out[key] as number) = value * (1 + z * spread);
  }
  return out;
}
