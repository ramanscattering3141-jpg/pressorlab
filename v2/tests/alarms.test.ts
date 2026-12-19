// Alarm limits. One table, read by the colours, the announcement and the log alike.

import { describe, expect, it } from 'vitest';
import { activeAlarms, alarmFor, CHANNEL_LABEL, LIMITS } from '../src/ui/alarms';
import { noInfusions, settle } from '../src/engine/simulate';
import { NORMAL } from '../src/engine/config';
import { scenarioById } from '../src/engine/scenarios';

describe('alarm limits', () => {
  it('names every channel it has limits for', () => {
    for (const channel of Object.keys(LIMITS)) {
      expect(CHANNEL_LABEL[channel as keyof typeof CHANNEL_LABEL], channel).toBeTruthy();
    }
  });

  it('orders its limits so that high priority is always further out than medium', () => {
    for (const [channel, l] of Object.entries(LIMITS)) {
      if (l.low) expect(l.low.high, channel).toBeLessThan(l.low.medium);
      if (l.high) expect(l.high.high, channel).toBeGreaterThan(l.high.medium);
    }
  });

  it('escalates as a value moves away from its limits', () => {
    expect(alarmFor('map', 80).priority).toBe(null);
    expect(alarmFor('map', 60).priority).toBe('medium');
    expect(alarmFor('map', 50).priority).toBe('high');
    expect(alarmFor('map', 50).low).toBe(true);
    expect(alarmFor('map', 140).priority).toBe('high');
    expect(alarmFor('map', 140).low).toBe(false);
  });

  it("moves the pressure limits to the case's own target", () => {
    // 80 mmHg is nothing at all against the default target and a caution against a target of 85;
    // 72 is below that target's high-priority limit while still being unremarkable by default.
    expect(alarmFor('map', 80).priority).toBe(null);
    expect(alarmFor('map', 80, 85).priority).toBe('medium');
    expect(alarmFor('map', 72).priority).toBe(null);
    expect(alarmFor('map', 72, 85).priority).toBe('high');
    expect(alarmFor('map', 72, 85).low).toBe(true);
  });

  it('leaves a healthy adult silent and a shocked one not', () => {
    expect(activeAlarms(settle(NORMAL).frame.haemo)).toHaveLength(0);
    const septic = settle(scenarioById.get('septic')!.params, noInfusions(), 15).frame.haemo;
    const alarms = activeAlarms(septic);
    expect(alarms.length).toBeGreaterThan(0);
    expect(alarms.map((a) => a.channel)).toContain('map');
    // Worst first, so the first line of the log is the thing that matters.
    expect(alarms[0].priority).toBe('high');
  });
});
