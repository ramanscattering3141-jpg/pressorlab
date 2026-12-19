// The transport control: run, pause, speed, clock jumps and the clock.
//
// In version 1 these lived in a top bar carrying eighteen controls, which wrapped to four rows at
// 375 pt before any content appeared. Here they are one compact bar, fixed within thumb reach at
// the bottom of a phone screen and sitting inline under the monitor on a wide one. Safe-area
// insets are respected so the bar clears the home indicator.

import { SPEEDS, useSim, type Speed } from '../store';
import { clockText } from './kit';

export function Transport() {
  const sim = useSim();
  return (
    <div class="transport" role="group" aria-label="Simulation transport">
      <button
        type="button"
        class={`btn primary transport-run ${sim.running ? 'on' : ''}`}
        onClick={() => sim.setRunning(!sim.running)}
        aria-label={sim.running ? 'Pause the simulation clock' : 'Start the simulation clock'}
      >
        {sim.running ? '❚❚ Pause' : '▶ Run'}
      </button>

      <span class="transport-clock" aria-label={`Simulation clock, ${clockText(sim.state.t)}`}>
        {clockText(sim.state.t)}
      </span>

      <span class="transport-speed" role="group" aria-label="Clock speed">
        {SPEEDS.map((s) => (
          <button
            key={s}
            type="button"
            class={`btn tiny ${sim.speed === s ? 'on' : ''}`}
            aria-pressed={sim.speed === s}
            onClick={() => sim.setSpeed(s as Speed)}
          >
            {s}×
          </button>
        ))}
      </span>

      <span class="transport-skip" role="group" aria-label="Jump the clock forward">
        {[5, 15, 30, 60].map((m) => (
          <button
            key={m}
            type="button"
            class="btn tiny"
            onClick={() => sim.skipMinutes(m)}
            title={`Advance ${m} minutes. Milrinone takes hours to reach steady state; this is how to teach it.`}
          >
            +{m}
          </button>
        ))}
      </span>
    </div>
  );
}
