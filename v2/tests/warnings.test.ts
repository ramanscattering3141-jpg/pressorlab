// The mechanism panel's warnings and the monitor's alarms are two sets of thresholds for the same
// channels. They are allowed to differ — an alarm says "look at this", a warning says "this is now
// doing harm" — but not to disagree, and not to drift apart quietly. This test holds each warning
// between the monitor's two limits for its channel, and makes sure the sentence a warning prints
// names the number that fired it.

import { describe, expect, it } from 'vitest';
import { NORMAL } from '../src/engine/config';
import { WARN_AT, warningsFor } from '../src/engine/explain';
import { LIMITS } from '../src/ui/alarms';
import { settle } from '../src/engine/simulate';


const BANDS: Array<{ channel: keyof typeof LIMITS; at: number; side: 'low' | 'high' }> = [
  { channel: 'wedge', at: WARN_AT.wedge, side: 'high' },
  { channel: 'cvp', at: WARN_AT.cvp, side: 'high' },
  { channel: 'svo2', at: WARN_AT.svo2 * 100, side: 'low' },
  { channel: 'heartRate', at: WARN_AT.heartRate, side: 'high' },
];

describe('the mechanism warnings and the monitor alarms', () => {
  for (const { channel, at, side } of BANDS) {
    it(`${String(channel)}: the warning sits between the monitor's two limits`, () => {
      const limits = LIMITS[channel]?.[side];
      expect(limits, `${String(channel)} has no ${side} alarm limit`).toBeDefined();
      const [nearer, further] = [limits!.medium, limits!.high];
      if (side === 'high') {
        expect(at, `${String(channel)} warns before the monitor even raises a medium alarm`).toBeGreaterThan(nearer);
        expect(at, `${String(channel)} warns only after the monitor is already at a high alarm`).toBeLessThanOrEqual(further);
      } else {
        expect(at).toBeLessThan(nearer);
        expect(at).toBeGreaterThanOrEqual(further);
      }
    });
  }

  it('the pressure warning fires at the target it names', () => {
    expect(WARN_AT.map).toBe(LIMITS.map!.low!.medium);
    // A bled, vasodilated patient, well under the target.
    const frame = settle({ ...NORMAL, bloodVolumeL: 3.6, arterialTone: 0.5 }).frame;
    expect(frame.haemo.map).toBeLessThan(WARN_AT.map);
    expect(warningsFor(frame).join(' ')).toContain(`${WARN_AT.map} mmHg`);
  });
});
