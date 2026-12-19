// Everything given that is not on a pump: fluid, blood and a diuretic.
//
// All three run on the clock. Nothing here steps the volume instantly, because a litre of
// crystalloid does not arrive instantly and does not stay. The panel shows what is still running,
// and it shows the running total of what has been given against what the circulation actually
// kept, which is the whole lesson of the first hour of a resuscitation.

import { FLUID } from '../engine/config';
import { diureticShape, renalResponse, totalVolumeMl } from '../engine/simulate';
import type { TimedAction } from '../engine/types';
import { useSim, type GiveAction } from '../store';

const CHOICES: GiveAction[] = [
  { kind: 'crystalloid', volumeMl: 250, overMinutes: 10, label: 'Balanced crystalloid 250 mL over 10 min' },
  { kind: 'crystalloid', volumeMl: 500, overMinutes: 15, label: 'Balanced crystalloid 500 mL over 15 min' },
  {
    kind: 'blood',
    volumeMl: FLUID.unitVolumeMl.value,
    overMinutes: 60,
    label: 'Packed red cells, 1 unit over 60 min',
  },
  {
    kind: 'blood',
    volumeMl: FLUID.unitVolumeMl.value,
    overMinutes: 15,
    label: 'Packed red cells, 1 unit over 15 min (rapid transfusion)',
  },
  { kind: 'diuretic', volumeMl: 0, overMinutes: 0, doseMg: 20, label: 'Furosemide 20 mg intravenously' },
  { kind: 'diuretic', volumeMl: 0, overMinutes: 0, doseMg: 40, label: 'Furosemide 40 mg intravenously' },
];

function running(a: TimedAction, t: number, perfusionPressure: number): string {
  if (a.kind === 'diuretic') {
    const since = (t - a.givenAtT) / 60;
    const renal = renalResponse(perfusionPressure);
    const flow = FLUID.diureticPeakMlPerMin.value * diureticShape(since) * ((2 * a.doseMg) / (a.doseMg + FLUID.diureticReferenceDoseMg.value)) * renal;
    return `Furosemide ${a.doseMg} mg, given ${Math.round(since)} min ago · passing ${Math.round(flow * 60)} mL/h${
      renal === 0 ? ' (renal perfusion pressure is below the threshold this model needs)' : ''
    }`;
  }
  const label = a.kind === 'blood' ? 'Red cells' : 'Crystalloid';
  return `${label} running at ${a.mlPerMin.toFixed(0)} mL/min · ${Math.round(a.remainingMl)} mL still to go`;
}

export function Actions() {
  const sim = useSim();
  const state = sim.state;
  const frame = sim.frame;
  const net = state.volumeDeltaMl;
  const given = state.crystalloidGivenMl;
  const transfusedMl = state.redCellMl / FLUID.redCellFraction.value;

  return (
    <div class="actions-panel">
      <div class="action-buttons">
        {CHOICES.map((c) => (
          <button key={c.label} type="button" class="btn" onClick={() => sim.giveAction(c)}>
            {c.label}
          </button>
        ))}
      </div>

      {state.actions.length > 0 && (
        <ul class="tight small running-actions">
          {state.actions.map((a) => (
            <li key={a.id}>{running(a, state.t, frame.haemo.map - frame.haemo.cvp)}</li>
          ))}
        </ul>
      )}

      <table class="data compact">
        <tbody>
          <tr>
            <th scope="row">Crystalloid given</th>
            <td class="num">{Math.round(given)} mL</td>
          </tr>
          <tr>
            <th scope="row">Red cells given</th>
            <td class="num">
              {transfusedMl === 0
                ? '0'
                : `${Math.round(transfusedMl / FLUID.unitVolumeMl.value)} unit${
                    transfusedMl / FLUID.unitVolumeMl.value >= 2 ? 's' : ''
                  }`}
            </td>
          </tr>
          <tr>
            <th scope="row">Net change in circulating volume</th>
            <td class="num">
              {net >= 0 ? '+' : '−'}
              {Math.round(Math.abs(net))} mL
            </td>
          </tr>
          <tr>
            <th scope="row">Circulating volume now</th>
            <td class="num">{(totalVolumeMl(sim.patient, state) / 1000).toFixed(2)} L</td>
          </tr>
        </tbody>
      </table>

      <p class="tiny muted">
        About a quarter of a crystalloid bolus is still inside the vessels once it has redistributed, so the
        difference between what was given and what the circulation kept grows with every bolus. Red cells stay.
        A diuretic needs a perfused kidney: below a renal perfusion pressure of{' '}
        {FLUID.renalPerfusionFloor.value} mmHg this model gives no diuresis at all, whatever the dose. These are
        documented assumptions, not measured responses — see what the model assumes.
      </p>
    </div>
  );
}
