// Noise and variation are seeded, so they are repeatable, and they are off unless asked for.

import { describe, expect, it } from 'vitest';
import { NORMAL } from '../src/engine/config';
import { CHANNEL_NOISE, NOISE_INTERVAL, reading, rng, varyPatient } from '../src/engine/noise';

describe('seeded noise', () => {
  it('gives the same sequence for the same seed', () => {
    const a = Array.from({ length: 5 }, rng(7));
    const b = Array.from({ length: 5 }, rng(7));
    const c = Array.from({ length: 5 }, rng(8));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('holds a reading still within its window and moves it between windows', () => {
    const first = reading('cardiacOutput', 5, 1, 7);
    expect(reading('cardiacOutput', 5, NOISE_INTERVAL - 0.5, 7)).toBe(first);
    expect(reading('cardiacOutput', 5, NOISE_INTERVAL + 1, 7)).not.toBe(first);
  });

  it('leaves a channel it has no figure for exactly alone', () => {
    expect(reading('coupling', 1.23, 10, 7)).toBe(1.23);
  });

  it('keeps readings near the truth, channel by channel', () => {
    for (const [channel, cv] of Object.entries(CHANNEL_NOISE)) {
      const samples = Array.from({ length: 200 }, (_, i) => reading(channel, 100, i * NOISE_INTERVAL, 11));
      const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
      expect(mean, channel).toBeGreaterThan(100 - 100 * cv);
      expect(mean, channel).toBeLessThan(100 + 100 * cv);
      for (const s of samples) expect(Math.abs(s - 100), channel).toBeLessThan(100 * cv * 5);
    }
  });

  it('draws a different but possible patient', () => {
    const a = varyPatient(NORMAL, 3);
    const b = varyPatient(NORMAL, 3);
    const c = varyPatient(NORMAL, 4);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a.weightKg).toBeGreaterThan(NORMAL.weightKg * 0.6);
    expect(a.weightKg).toBeLessThan(NORMAL.weightKg * 1.4);
    expect(a.lvContractility).toBeGreaterThan(0);
    expect(a.bloodVolumeL).toBeGreaterThan(NORMAL.bloodVolumeL * 0.8);
  });
});
