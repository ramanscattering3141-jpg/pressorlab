// Alarm limits, in one table.
//
// Until now each limit was written inline beside the number it governed, which meant the monitor,
// the announcement and anything else that wanted to know what was alarming had to repeat them.
// They live here instead, and everything reads them: the colours, the screen-reader announcement,
// and the alarm log that the debrief prints.
//
// Priorities follow the convention of bedside monitors rather than a standard this project can
// claim to implement: high for something that needs an answer now, medium for something that needs
// an answer soon, low for a statement about the equipment rather than the patient. The limits
// themselves are ordinary adult defaults; a real unit sets them per patient, and a case's own
// target overrides the pressure limits here.

import type { Haemodynamics } from '../engine/types';

export type Priority = 'high' | 'medium' | 'low';

export interface Limits {
  low?: { medium: number; high: number };
  high?: { medium: number; high: number };
}

/** Channel → limits. Keys are the names on Haemodynamics, so nothing has to be mapped by hand. */
export const LIMITS: Partial<Record<keyof Haemodynamics, Limits>> = {
  heartRate: { low: { medium: 50, high: 40 }, high: { medium: 120, high: 150 } },
  systolic: { low: { medium: 90, high: 75 }, high: { medium: 180, high: 210 } },
  map: { low: { medium: 65, high: 55 }, high: { medium: 110, high: 130 } },
  cardiacOutput: { low: { medium: 3.5, high: 2.5 }, high: { medium: 9, high: 12 } },
  strokeVolume: { low: { medium: 45, high: 30 }, high: { medium: 140, high: 170 } },
  svr: { low: { medium: 700, high: 500 }, high: { medium: 1600, high: 2200 } },
  cvp: { high: { medium: 12, high: 18 } },
  sao2: { low: { medium: 94, high: 90 } },
  lactate: { high: { medium: 2, high: 4 } },
  wedge: { high: { medium: 18, high: 25 } },
  pvr: { high: { medium: 250, high: 400 } },
  svo2: { low: { medium: 60, high: 50 } },
};

/** Human names, for the log and the announcement. */
export const CHANNEL_LABEL: Partial<Record<keyof Haemodynamics, string>> = {
  heartRate: 'Heart rate',
  systolic: 'Systolic pressure',
  map: 'MAP',
  cardiacOutput: 'Cardiac output',
  strokeVolume: 'Stroke volume',
  svr: 'SVR',
  cvp: 'CVP',
  sao2: 'Arterial saturation',
  lactate: 'Lactate',
  wedge: 'Wedge pressure',
  pvr: 'PVR',
  svo2: 'Mixed venous saturation',
};

export interface AlarmState {
  priority: Priority | null;
  low: boolean;
}

/**
 * Where a value sits against its limits. `targetMap` lets a case move the pressure limits to the
 * pressure it is titrating to, because 65 mmHg is a default and not a fact.
 */
export function alarmFor(channel: keyof Haemodynamics, value: number, targetMap?: number): AlarmState {
  let limits = LIMITS[channel];
  if (!limits) return { priority: null, low: false };
  if ((channel === 'map' || channel === 'systolic') && targetMap !== undefined && limits.low) {
    const offset = channel === 'map' ? 0 : 25; // a systolic limit sits above the mean it implies
    limits = { ...limits, low: { medium: targetMap + offset, high: targetMap + offset - 10 } };
  }
  if (limits.low && value <= limits.low.high) return { priority: 'high', low: true };
  if (limits.high && value >= limits.high.high) return { priority: 'high', low: false };
  if (limits.low && value <= limits.low.medium) return { priority: 'medium', low: true };
  if (limits.high && value >= limits.high.medium) return { priority: 'medium', low: false };
  return { priority: null, low: false };
}

/** Every channel currently in alarm, worst first, as the monitor and the log both want it. */
export function activeAlarms(h: Haemodynamics, targetMap?: number): Array<{
  channel: keyof Haemodynamics;
  label: string;
  priority: Priority;
  low: boolean;
  value: number;
}> {
  const out: ReturnType<typeof activeAlarms> = [];
  for (const channel of Object.keys(LIMITS) as Array<keyof Haemodynamics>) {
    const value = h[channel];
    if (typeof value !== 'number') continue;
    const scaled = channel === 'sao2' || channel === 'svo2' ? value * 100 : value;
    const state = alarmFor(channel, scaled, targetMap);
    if (!state.priority) continue;
    out.push({
      channel,
      label: CHANNEL_LABEL[channel] ?? String(channel),
      priority: state.priority,
      low: state.low,
      value: scaled,
    });
  }
  return out.sort((a, b) => (a.priority === b.priority ? 0 : a.priority === 'high' ? -1 : 1));
}
