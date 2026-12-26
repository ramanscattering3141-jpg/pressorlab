// Medication comparison: the same patient, one drug at a time, run to a steady state.
//
// Each column is a separate run of the engine from the identical starting physiology, so the
// differences between columns are the drugs and nothing else.
//
// Everything this page takes IN is editable here: the dose of each drug, and all sixteen of the
// patient's own parameters, in the same units and against the same limits the physiology
// laboratory uses. The patient is held locally, so experimenting here cannot disturb a case that
// is running in another tab of the application.
//
// What is NOT editable is the result table. Those numbers are what the model computed from the
// inputs above; typing a mean arterial pressure into a cell would make the page a spreadsheet and
// would make every column a claim with nothing behind it. To move a number in the table, move the
// thing that causes it and run it again.

import { useState } from 'preact/hooks';
import { DRUGS, receptorEffect } from '../engine/pharmacology';
import { noInfusions, settle, type Frame } from '../engine/simulate';
import { DRUG_IDS, RECEPTORS, RECEPTOR_LABEL, type DrugId } from '../engine/types';
import { Card, Disclaimer } from '../ui/kit';
import { GROUPS } from '../ui/PhysioPanel';
import { doseReadout, readoutToDose, toDisplayDose, useDoseUnits } from '../ui/units';
import { useSim } from '../store';
import type { PatientParams } from '../engine/types';
import { href } from '../router';

const ROWS: Array<{ label: string; unit: string; dp: number; read: (f: Frame) => number; good: 'up' | 'down' | 'none' }> = [
  { label: 'MAP', unit: 'mmHg', dp: 0, read: (f) => f.haemo.map, good: 'none' },
  { label: 'Heart rate', unit: '/min', dp: 0, read: (f) => f.haemo.heartRate, good: 'none' },
  { label: 'Cardiac output', unit: 'L/min', dp: 2, read: (f) => f.haemo.cardiacOutput, good: 'none' },
  { label: 'Stroke volume', unit: 'mL', dp: 0, read: (f) => f.haemo.strokeVolume, good: 'none' },
  { label: 'SVR', unit: 'dyn·s·cm⁻⁵', dp: 0, read: (f) => f.haemo.svr, good: 'none' },
  { label: 'PVR', unit: 'dyn·s·cm⁻⁵', dp: 0, read: (f) => f.haemo.pvr, good: 'none' },
  { label: 'CVP', unit: 'mmHg', dp: 1, read: (f) => f.haemo.cvp, good: 'none' },
  { label: 'PAOP', unit: 'mmHg', dp: 1, read: (f) => f.haemo.wedge, good: 'none' },
  { label: 'Mean systemic filling pressure', unit: 'mmHg', dp: 1, read: (f) => f.haemo.pmsf, good: 'none' },
  { label: 'SvO₂', unit: '%', dp: 0, read: (f) => f.haemo.svo2 * 100, good: 'up' },
  { label: 'Lactate', unit: 'mmol/L', dp: 1, read: (f) => f.haemo.lactate, good: 'down' },
  { label: 'Ea/Ees', unit: '', dp: 2, read: (f) => f.haemo.coupling, good: 'none' },
  { label: 'Rate–pressure product', unit: '', dp: 0, read: (f) => f.haemo.ratePressureProduct, good: 'down' },
];

export function ComparePage() {
  const sim = useSim();
  const units = useDoseUnits();
  const [selected, setSelected] = useState<DrugId[]>(['norepinephrine', 'vasopressin', 'epinephrine']);
  // The patient this page runs on. It starts as whoever is loaded and is then this page's own, so
  // that trying a different ventricle here does not change a case in progress.
  const [patient, setPatient] = useState<PatientParams>(sim.patient);
  const [from, setFrom] = useState(sim.scenarioId ? `scenario: ${sim.scenarioId}` : 'the patient currently loaded');
  const [dirty, setDirty] = useState(false);
  const [doses, setDoses] = useState<Record<DrugId, number>>(() => {
    const d = {} as Record<DrugId, number>;
    for (const id of DRUG_IDS) d[id] = DRUGS[id].doseRange.typicalStart;
    return d;
  });
  // The columns run in the order the drugs are listed, not the order they happened to be clicked.
  // Clicking Epi off and on again used to move its column to the end of the table, which makes two
  // readings of the same comparison look like two different comparisons.
  const chosen = DRUG_IDS.filter((id) => selected.includes(id));
  const [results, setResults] = useState<{ baseline: Frame; byDrug: Partial<Record<DrugId, Frame>>; patientNote: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const run = () => {
    setBusy(true);
    // Deliberately synchronous: the engine is fast enough, and a deterministic result that appears
    // all at once is easier to read than one that fills in.
    setTimeout(() => {
      const baseline = settle(patient).frame;
      const byDrug: Partial<Record<DrugId, Frame>> = {};
      for (const id of chosen) {
        const inf = noInfusions();
        inf[id] = { on: true, dose: doses[id] };
        byDrug[id] = settle(patient, inf, 25).frame;
      }
      setResults({ baseline, byDrug, patientNote: from });
      setDirty(false);
      setBusy(false);
    }, 0);
  };

  const toggle = (id: DrugId) => {
    setDirty(true);
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const setDose = (id: DrugId, value: number) => {
    setDirty(true);
    setDoses({ ...doses, [id]: Math.max(0, Number.isFinite(value) ? value : 0) });
  };

  const edit = (key: keyof PatientParams, value: number) => {
    if (!Number.isFinite(value)) return;
    setDirty(true);
    setFrom('a patient edited on this page');
    setPatient((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <main class="page">
      <h1 class="visually-first">Medication comparison</h1>
      <Disclaimer />
      <div class="grid2">
        <Card title="Drugs to compare">
          <div class="stack" style="gap:6px">
            {DRUG_IDS.map((id) => {
              const d = DRUGS[id];
              const on = selected.includes(id);
              return (
                <div key={id} class="compare-drug" style={`--drug:${d.colour}`}>
                  <button
                    type="button"
                    class={`btn tiny ${on ? 'on' : ''}`}
                    aria-pressed={on}
                    onClick={() => toggle(id)}
                    style="min-width:7.5em"
                  >
                    {d.short}
                  </button>
                  <span class="row" style="gap:4px; align-items:center; flex-wrap:nowrap">
                    <button
                      type="button"
                      class="btn tiny step"
                      aria-label={`Decrease the ${d.name} dose by one step`}
                      onClick={() => setDose(id, Math.max(0, doses[id] - d.doseRange.step))}
                    >
                      −
                    </button>
                    <input
                      class="dose-entry"
                      type="number"
                      min="0"
                      step={toDisplayDose(d, d.doseRange.step, patient.weightKg, units)}
                      aria-label={`${d.name} dose, ${doseReadout(d, doses[id], patient.weightKg, units).primary.unit}`}
                      value={toDisplayDose(d, doses[id], patient.weightKg, units)}
                      onInput={(e) =>
                        setDose(id, readoutToDose(d, Number((e.target as HTMLInputElement).value), patient.weightKg, units))
                      }
                    />
                    <button
                      type="button"
                      class="btn tiny step"
                      aria-label={`Increase the ${d.name} dose by one step`}
                      onClick={() => setDose(id, doses[id] + d.doseRange.step)}
                    >
                      +
                    </button>
                  </span>
                  <span class="tiny muted dose-both">
                    {(() => {
                      // The box takes the unit the panel leads with, the same one the simulator uses,
                      // and the companion is the other reading where the drug has one.
                      const r = doseReadout(d, doses[id], patient.weightKg, units);
                      return (
                        <>
                          {r.primary.unit}
                          {r.secondary ? ` · ${r.secondary.text} ${r.secondary.unit}` : null}
                        </>
                      );
                    })()}
                  </span>
                </div>
              );
            })}
          </div>
          <div class="row" style="margin-top:10px">
            <button type="button" class="btn primary" disabled={busy || selected.length === 0} onClick={run}>
              {busy ? 'Running…' : 'Run comparison'}
            </button>
            <span class="tiny muted">
              Each column is run on the patient as they are now, for 25 simulated minutes, from the same
              starting point.
            </span>
          </div>
        </Card>

        <Card title="Receptor profiles at the doses chosen">
          <div class="scroll-x" tabIndex={0} role="group" aria-label="Receptor profiles at the doses chosen, scrolls sideways">
            <table class="data">
              <thead>
                <tr>
                  <th>Drug</th>
                  {RECEPTORS.map((r) => (
                    <th key={r} class="num">
                      {RECEPTOR_LABEL[r]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {chosen.map((id) => (
                  <tr key={id}>
                    <td style={`color:${DRUGS[id].textColour}; font-weight:600`}>{DRUGS[id].short}</td>
                    {RECEPTORS.map((r) => {
                      const v = receptorEffect(DRUGS[id].receptors[r], doses[id]);
                      return (
                        <td key={r} class="num" style={v < 0.02 ? 'color:var(--ink-faint)' : ''}>
                          {v < 0.005 ? '—' : `${(v * 100).toFixed(0)}%`}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p class="tiny muted">
            Fraction of each receptor's modelled maximum effect at the dose in the box, from the dose–response
            curves in the pharmacology module. These are the model's parameters, chosen to reproduce the
            clinically described behaviour of each drug — they are not measured receptor occupancies.
          </p>
        </Card>
      </div>

      <Card
        title="The patient these columns are run on"
        right={
          <button
            type="button"
            class="btn tiny"
            onClick={() => {
              setPatient(sim.patient);
              setFrom(sim.scenarioId ? `scenario: ${sim.scenarioId}` : 'the patient currently loaded');
              setDirty(true);
            }}
          >
            Reload the patient from the simulator
          </button>
        }
      >
        <p class="tiny muted">
          Every number here is editable, and every one of them is an input to the model rather than an output
          of it. They are this page's own copy, so changing one cannot disturb a case you have running. The
          same parameters, with the same limits, are on sliders in the{' '}
          <a href={href('/sandbox')}>physiology laboratory</a>.
        </p>
        <div class="patient-edit">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <div class="card-title" style="margin-bottom:2px">
                {g.title}
              </div>
              {g.controls.map((c) => (
                <label key={c.key} class="patient-field">
                  <span class="tiny" title={c.hint}>
                    {c.label}
                  </span>
                  <input
                    type="number"
                    min={c.min}
                    max={c.max}
                    step={c.step}
                    value={Number((patient[c.key] as number).toFixed(4))}
                    onInput={(e) => edit(c.key, Number((e.target as HTMLInputElement).value))}
                  />
                  <span class="tiny muted">{c.format(patient[c.key] as number)}</span>
                </label>
              ))}
            </div>
          ))}
        </div>
      </Card>

      {results && (
        <Card
          title="Result"
          class="scroll-x"
          right={
            dirty ? (
              <span class="tiny warn-text">The inputs have changed since this was run</span>
            ) : (
              <span class="tiny muted">computed, not editable</span>
            )
          }
        >
          <table class="data">
            <thead>
              <tr>
                <th>Variable</th>
                <th class="num">Baseline</th>
                {chosen.map((id) => (
                  <th key={id} class="num" style={`color:${DRUGS[id].textColour}`}>
                    {DRUGS[id].short}
                    <div class="tiny muted">
                      {(() => {
                        const r = doseReadout(DRUGS[id], doses[id], patient.weightKg, units);
                        return `${r.primary.text} ${r.primary.unit}`;
                      })()}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.label}>
                  <td>
                    {row.label} {row.unit && <span class="tiny muted">{row.unit}</span>}
                  </td>
                  <td class="num">{row.read(results.baseline).toFixed(row.dp)}</td>
                  {chosen.map((id) => {
                    const f = results.byDrug[id];
                    if (!f) return <td key={id} class="num">—</td>;
                    const v = row.read(f);
                    const delta = v - row.read(results.baseline);
                    return (
                      <td key={id} class="num">
                        {v.toFixed(row.dp)}
                        <span class="tiny muted">
                          {' '}
                          ({delta >= 0 ? '+' : '−'}
                          {Math.abs(delta).toFixed(row.dp)})
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p class="tiny muted" style="margin-top:6px">
            Run on {results.patientNote}. These cells are what the model computed from the inputs above; they
            cannot be typed into, because a number in this table only means anything if something produced it.
            To move one, move its cause and run it again. Nothing here is a recommendation: a column that raises the pressure
            most is not therefore the best drug, and the oxygen columns are often where the difference lies.
          </p>
        </Card>
      )}
    </main>
  );
}
