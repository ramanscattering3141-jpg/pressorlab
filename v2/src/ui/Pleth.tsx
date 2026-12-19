// The plethysmograph.
//
// A pulse oximeter does not measure pressure: it measures how much the tissue it is clipped to
// changes volume with each beat. So this trace is drawn from the two things that decide that —
// how much blood each beat delivers to the periphery, and how constricted the periphery is — and
// from nothing else. It is derived from the model, not measured by it, and the monitor says so.
//
// What it is for: the amplitude falls when the stroke volume falls and when vasoconstriction
// shuts the periphery down, which is why a pleth can flatten while the arterial pressure looks
// better than ever. That dissociation is the whole teaching point and it is the reason the trace
// is worth drawing at all.

import { useRef } from 'preact/hooks';
import type { Haemodynamics } from '../engine/types';

const WINDOW_SECONDS = 6;
const SAMPLES_PER_SECOND = 60;
const CYCLE_SAMPLES = 96;

/**
 * One beat of a peripheral volume pulse, 0–1. A fast upstroke, a dicrotic notch whose depth falls
 * with vasoconstriction, and a slow decay.
 */
function cycleShape(tone: number): number[] {
  const out: number[] = [];
  const notch = Math.max(0.02, 0.16 / Math.max(0.4, tone));
  for (let i = 0; i < CYCLE_SAMPLES; i++) {
    const u = i / CYCLE_SAMPLES;
    let v: number;
    if (u < 0.12) v = Math.sin((u / 0.12) * (Math.PI / 2));
    else if (u < 0.42) {
      const d = (u - 0.12) / 0.3;
      v = 1 - 0.55 * d;
    } else if (u < 0.5) {
      const d = (u - 0.42) / 0.08;
      v = 0.45 - notch * Math.sin(d * Math.PI);
    } else {
      const d = (u - 0.5) / 0.5;
      v = 0.45 * Math.exp(-2.2 * d);
    }
    out.push(Math.max(0, v));
  }
  return out;
}

/**
 * Perfusion index: the share of the full trace height this beat fills. Stroke volume sets how much
 * blood arrives; arterial tone sets how much of it reaches the finger.
 */
export function perfusionIndex(strokeVolume: number, arterialTone: number): number {
  const flow = Math.max(0, strokeVolume) / 70;
  const periphery = 1 / (1 + 1.6 * Math.max(0, arterialTone - 1));
  return Math.max(0.04, Math.min(1, flow * periphery));
}

export function Pleth(props: { haemo: Haemodynamics; arterialTone: number; t: number; height?: number }) {
  const buf = useRef<number[]>([]);
  const lastT = useRef(props.t);
  const phase = useRef(0);

  const pi = perfusionIndex(props.haemo.strokeVolume, props.arterialTone);
  const cycle = cycleShape(props.arterialTone).map((v) => v * pi);
  let dt = props.t - lastT.current;
  if (dt < 0 || dt > 30) {
    buf.current = [];
    dt = 0;
  }
  lastT.current = props.t;
  const capacity = WINDOW_SECONDS * SAMPLES_PER_SECOND;
  const wanted = Math.min(capacity, Math.round(dt * SAMPLES_PER_SECOND));
  const stepSeconds = wanted > 0 ? dt / wanted : 0;
  for (let i = 0; i < wanted; i++) {
    phase.current = (phase.current + (stepSeconds * props.haemo.heartRate) / 60) % 1;
    buf.current.push(cycle[Math.floor(phase.current * CYCLE_SAMPLES) % CYCLE_SAMPLES]);
  }
  if (buf.current.length === 0) {
    for (let i = 0; i < capacity; i++) {
      buf.current.push(cycle[Math.floor((((i * props.haemo.heartRate) / 60 / SAMPLES_PER_SECOND) * CYCLE_SAMPLES)) % CYCLE_SAMPLES]);
    }
  }
  if (buf.current.length > capacity) buf.current = buf.current.slice(buf.current.length - capacity);

  const pts = buf.current;
  const h = props.height ?? 56;
  const w = 600;
  const y = (v: number) => h - v * (h - 4) - 2;
  const x = (i: number) => (i / (capacity - 1)) * w;
  const offset = capacity - pts.length;
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i + offset).toFixed(1)} ${y(p).toFixed(1)}`).join(' ');

  return (
    <svg
      class="waveform pleth"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Plethysmograph, derived from stroke volume and vasomotor tone rather than measured. Perfusion index ${(
        pi * 100
      ).toFixed(0)} per cent of full amplitude at ${props.haemo.heartRate.toFixed(0)} beats per minute.`}
    >
      <path d={d} fill="none" stroke="var(--trace-pleth)" stroke-width="1.6" vector-effect="non-scaling-stroke" />
    </svg>
  );
}
