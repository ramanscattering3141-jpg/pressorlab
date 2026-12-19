// Area 4: the mechanism and explanation panel.
//
// The text comes from engine/explain.ts, which reads the directions of change off the numbers the
// model produced. The panel re-renders as the patient responds, so what it says and what the
// monitor shows cannot drift apart.

import { explainDoseChange, describeState, warningsFor } from '../engine/explain';
import { receptorActivityByDrug } from '../engine/simulate';
import { useSim } from '../store';
import { Card } from './kit';

export function MechanismPanel(props: { compact?: boolean }) {
  const sim = useSim();
  const perDrug = receptorActivityByDrug(sim.state);
  const lastDrugChange = sim.log.find((e) => e.kind === 'drug' && e.before && e.drug);
  const explanation =
    lastDrugChange && lastDrugChange.before
      ? explainDoseChange(
          lastDrugChange.drug!,
          lastDrugChange.oldDose ?? 0,
          lastDrugChange.newDose ?? 0,
          lastDrugChange.before,
          sim.frame,
          perDrug,
        )
      : null;
  const warnings = warningsFor(sim.frame);
  const state = describeState(sim.frame);

  return (
    <Card title="Mechanism" class="mech">
      {warnings.length > 0 && (
        <div class="alertlist" style="margin-bottom:8px">
          {warnings.map((w) => (
            <div key={w} class="alert warn">
              {w}
            </div>
          ))}
        </div>
      )}

      {explanation ? (
        <>
          <p class="small" style="font-weight:600">{explanation.headline}</p>
          {explanation.sections.map((s) => (
            <div key={s.heading} class="mech-step">
              <div class="step-title">{s.heading}</div>
              {s.body.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          ))}
          {/* The explanation carries its own copy of the warnings, read off the same frame as the
              block at the top of this card. Printing both put every warning on the screen twice, in
              two different colours, as though they were two different findings. The top block is
              the one kept: it is there whether or not an infusion has been changed. */}
        </>
      ) : (
        <>
          <p class="small muted">
            Change an infusion and this panel will trace what happened, from receptor occupancy to the
            number on the monitor. Until then, here is what the model makes of this patient as it stands.
          </p>
          <ul class="tight small">
            {state.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </>
      )}

      {explanation && (
        <details class="more">
          <summary>How this patient looks right now</summary>
          <ul class="tight small">
            {state.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
