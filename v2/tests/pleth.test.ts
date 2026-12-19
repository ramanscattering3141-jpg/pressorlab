// The plethysmograph is derived, and what it is derived from matters.

import { describe, expect, it } from 'vitest';
import { perfusionIndex } from '../src/ui/Pleth';

describe('perfusion index', () => {
  it('falls when the stroke volume falls', () => {
    expect(perfusionIndex(40, 1)).toBeLessThan(perfusionIndex(70, 1));
  });

  it('falls when the periphery is constricted, at the same stroke volume', () => {
    expect(perfusionIndex(70, 2)).toBeLessThan(perfusionIndex(70, 1));
  });

  it('can flatten while the stroke volume is unchanged, which is the point', () => {
    // A pure vasoconstrictor raises the pressure and shuts the finger down. The trace says so
    // even when every pressure on the monitor looks better.
    expect(perfusionIndex(70, 2.5)).toBeLessThan(perfusionIndex(70, 1) * 0.5);
  });

  it('stays inside its own scale', () => {
    for (const sv of [0, 10, 70, 200]) {
      for (const tone of [0.5, 1, 3]) {
        const pi = perfusionIndex(sv, tone);
        expect(pi).toBeGreaterThan(0);
        expect(pi).toBeLessThanOrEqual(1);
      }
    }
  });
});
