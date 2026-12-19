// The trend charts' y-axis. A chart that scales to its own data turns a patient who did nothing
// into a patient who did something, which is the one thing a teaching trend must not do.

import { describe, expect, it } from 'vitest';
import { SERIES, yWindow } from '../src/ui/TrendChart';

describe('the trend y-axis', () => {
  it('never draws a window narrower than the channel deserves', () => {
    for (const spec of SERIES) {
      const flat = [40, 40, 40];
      const { lo, hi } = yWindow(flat, spec);
      expect(hi - lo, spec.label).toBeGreaterThanOrEqual(spec.minSpan - 1e-9);
    }
  });

  it('contains the data it is given', () => {
    for (const spec of SERIES) {
      const vals = [10, 55, 32];
      const { lo, hi } = yWindow(vals, spec);
      expect(lo, spec.label).toBeLessThanOrEqual(Math.min(...vals));
      expect(hi, spec.label).toBeGreaterThanOrEqual(Math.max(...vals));
    }
  });

  it('never opens below zero, because none of these channels goes there', () => {
    for (const spec of SERIES) {
      const { lo } = yWindow([0.2, 0.3], spec);
      expect(lo, spec.label).toBeGreaterThanOrEqual(0);
    }
  });

  it('still lets a real change fill the picture', () => {
    // Dobutamine in cardiogenic shock takes cardiac output from 3.4 to 4.5 L/min. That has to be
    // a change you can see, not a wrinkle at the bottom of a wide axis.
    const co = SERIES.find((s) => s.key === 'co')!;
    const { lo, hi } = yWindow([3.4, 4.5], co);
    expect((4.5 - 3.4) / (hi - lo)).toBeGreaterThan(0.4);
  });

  it('every channel declares a span', () => {
    for (const spec of SERIES) expect(spec.minSpan, spec.label).toBeGreaterThan(0);
  });
});
