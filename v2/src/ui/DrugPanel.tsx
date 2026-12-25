// An infusion pump.
//
// The pump holds a concentration and a rate. The delivered dose is calculated from them, and the
// dose is the only thing the engine ever sees. That is deliberate: make up the drug at a different
// concentration, keep the delivered dose the same, and the patient does exactly the same thing —
// which is the point of the "keep delivered dose" switch below.

import { useState } from 'preact/hooks';
import { DRUG_CONTENT } from '../content/drugs';
import { DRUGS, doseToRate, rateToDose, receptorEffect } from '../engine/pharmacology';
import { renalScaling } from '../engine/simulate';
import { activeCeiling, institutionalCeiling, useExtendedRange } from './ceilings';
import { doseReadout, readoutToDose, toDisplayDose, useDoseUnits, SLIDER_STEPS, sliderDose, sliderExponent, sliderPosition } from './units';
import { RECEPTOR_LABEL, RECEPTORS, type DrugId, type Receptor } from '../engine/types';
import type { PumpSetting } from '../store';
import { loadingDose, useSim } from '../store';

/** The first sentence of a note, for a caption that is read every time the control is used. */
function firstSentence(note: string): string {
  // A full stop that ends a sentence, not the one inside "2.4": it has to be followed by a space
  // or be the end of the note.
  const m = note.match(/^[\s\S]*?\.(?=\s|$)/);
  return m ? m[0] : note;
}

/** Whatever follows it, so a one-sentence note does not get a disclosure triangle with nothing in it. */
function rest(note: string): string {
  return note.slice(firstSentence(note).length).trim();
}

function Receptors(props: { id: DrugId; activity: Record<Receptor, number> }) {
  const drug = DRUGS[props.id];
  const shown = RECEPTORS.filter((r) => drug.receptors[r]);
  return (
    <div class="receptor-bars">
      {shown.map((r) => {
        // An infusion just started reads a fraction of a per cent while the effect site fills.
        // Rounded to a whole number that is four bars of 0% under a running pump, which looks
        // like a broken panel rather than a drug on its way. Say what it is instead.
        const pct = Math.min(100, props.activity[r] * 100);
        const text = pct <= 0 ? '0%' : pct < 0.5 ? '<1%' : `${pct.toFixed(0)}%`;
        const width = pct <= 0 ? 0 : Math.max(1.5, pct);
        return (
          <>
            <span key={`${r}-l`} class="muted">
              {RECEPTOR_LABEL[r]}
            </span>
            <span key={`${r}-b`} class="bar">
              <span style={`width:${width.toFixed(1)}%`} />
            </span>
            <span key={`${r}-v`} class="num muted" style="text-align:right">
              {text}
            </span>
          </>
        );
      })}
    </div>
  );
}

export function DrugPanel(props: {
  id: DrugId;
  perDrug: Record<DrugId, Record<Receptor, number>>;
  compact?: boolean;
  /** Opens this drug's evidence drawer. Rendered in the pump's own action row, because a button
      floating under the card belonged visually to nothing. */
  onReference?: () => void;
}) {
  const sim = useSim();
  const units = useDoseUnits();
  const extended = useExtendedRange();
  const drug = DRUGS[props.id];
  const pump: PumpSetting = sim.pumps[props.id];
  const [keepDose, setKeepDose] = useState(true);
  // What is in the dose box while it is being typed in. The panel re-renders on every simulation
  // tick, and a controlled input would have its value replaced out from under the keystrokes: type
  // "2.4" and the box is back to 1.8 before the entry is committed. So while a draft exists the box
  // shows the draft, and the draft is cleared when the entry is committed or abandoned.
  const [draft, setDraft] = useState<string | null>(null);
  const [showMech, setShowMech] = useState(false);
  const weight = sim.patient.weightKg;
  // The same factor the engine applies to this drug's plateau and time constant, so the readout
  // names the level the infusion is actually heading for rather than the dose that was set.
  const renalFactor = renalScaling(drug, sim.patient.creatinineClearance);
  const dose = rateToDose(drug, pump.rateMlPerHour, pump.perMl, weight);
  const content = DRUG_CONTENT[props.id];
  const load = loadingDose(props.id, weight);
  const readout = doseReadout(drug, dose, weight, units);
  const institutional = institutionalCeiling(props.id);
  const ceiling = activeCeiling(drug, extended);
  const loadingNow = sim.loading[props.id] && sim.state.t < sim.loading[props.id]!.untilT;
  // The dose control works in whatever unit the readout leads with, so what is typed is what the
  // chart would say. The engine still only ever sees drug.doseUnit; readoutToDose does the one
  // conversion, in one place.
  const unitShown = readout.primary.unit;
  const doseShown = toDisplayDose(drug, dose, weight, units);
  const ceilingShown = toDisplayDose(drug, ceiling, weight, units);
  const stepShown = toDisplayDose(drug, drug.doseRange.step, weight, units);
  const taper = sliderExponent(toDisplayDose(drug, drug.doseRange.typicalStart, weight, units), ceilingShown);

  const setRate = (mlPerHour: number) => sim.setPump(props.id, { rateMlPerHour: Math.max(0, mlPerHour) });
  const setDose = (d: number) =>
    sim.setPump(props.id, { rateMlPerHour: doseToRate(drug, Math.max(0, d), pump.perMl, weight) });
  const setConcentration = (perMl: number) => {
    if (keepDose) {
      // Same drug, same dose, different bag: the rate changes and the patient does not notice.
      sim.setPump(props.id, { perMl, rateMlPerHour: doseToRate(drug, dose, perMl, weight) });
    } else {
      sim.setPump(props.id, { perMl });
    }
  };

  // The in-use fraction of each receptor's maximum, at the dose currently reaching the effect site.
  const effectLevel = sim.state.effect[props.id];
  const atSite = {} as Record<Receptor, number>;
  for (const r of RECEPTORS) atSite[r] = receptorEffect(drug.receptors[r], effectLevel);

  return (
    <div class={`pump ${pump.on ? 'running' : ''}`} style={`--drug:${drug.colour}`}>
      <div class="pump-head">
        <span class="name">{drug.name}</span>
        {drug.altName && <span class="alt">{drug.altName}</span>}
        <span class="spacer" />
        <span class="dose-readout">
          {pump.on ? (
            <>
              <span>
                {readout.primary.text} <span class="tiny muted">{readout.primary.unit}</span>
              </span>
              {readout.secondary && (
                <span class="tiny muted second">
                  {readout.secondary.text} {readout.secondary.unit}
                </span>
              )}
              <span class="tiny muted second">{pump.rateMlPerHour.toFixed(1)} mL/h</span>
            </>
          ) : (
            <span class="tiny muted">not running</span>
          )}
        </span>
      </div>

      <div class="row" style="gap:6px; margin-top:4px">
        <button
          type="button"
          class={`btn tiny ${pump.on ? 'on' : ''}`}
          onClick={() => sim.setPump(props.id, { on: !pump.on })}
        >
          {pump.on ? 'Running' : 'Start'}
        </button>
        {pump.on && (
          <button type="button" class="btn tiny" onClick={() => sim.setPump(props.id, { on: false })}>
            Stop
          </button>
        )}
        {load !== null && pump.on && (
          <button
            type="button"
            class={`btn tiny ${loadingNow ? 'on' : ''}`}
            title={drug.loading!.note}
            onClick={() => sim.bolus(props.id)}
            disabled={!!loadingNow}
          >
            {loadingNow ? 'Loading…' : `Loading dose (${drug.loading!.mcgPerKg} mcg/kg)`}
          </button>
        )}
        <span class="spacer" style="flex:1" />
        {props.onReference && (
          <button type="button" class="btn tiny" onClick={props.onReference}>
            Evidence
          </button>
        )}
        <button type="button" class="btn tiny" onClick={() => setShowMech(!showMech)} aria-expanded={showMech}>
          {showMech ? 'Hide mechanism' : 'Mechanism'}
        </button>
      </div>

      <div class="pump-fields">
        <label for={`conc-${props.id}`}>Concentration</label>
        <span class="row conc-row" style="gap:6px">
          <select
            id={`conc-${props.id}`}
            value={String(pump.perMl)}
            onChange={(e) => setConcentration(Number((e.target as HTMLSelectElement).value))}
          >
            {drug.concentrations.map((c) => (
              <option key={c.perMl} value={String(c.perMl)}>
                {c.label}
              </option>
            ))}
            {!drug.concentrations.some((c) => c.perMl === pump.perMl) && (
              <option value={String(pump.perMl)}>{pump.perMl} {drug.concentrationUnit}</option>
            )}
          </select>
          <label class="tiny muted" style="display:flex; gap:4px; align-items:center">
            <input type="checkbox" checked={keepDose} onChange={(e) => setKeepDose((e.target as HTMLInputElement).checked)} />
            keep delivered dose
          </label>
        </span>

        <label for={`rate-${props.id}`}>Rate</label>
        <span class="row" style="gap:6px">
          <input
            id={`rate-${props.id}`}
            type="number"
            min="0"
            step="0.1"
            value={Number(pump.rateMlPerHour.toFixed(2))}
            onChange={(e) => setRate(Number((e.target as HTMLInputElement).value))}
          />
          <span class="tiny muted">mL/h</span>
        </span>

        <label for={`dose-${props.id}`}>Dose</label>
        <span>
          <span class="row" style="gap:6px;align-items:center">
            <button
              type="button"
              class="btn tiny step"
              onClick={() => setDose(Math.max(0, dose - drug.doseRange.step))}
              title={`Down one step (${stepShown} ${unitShown})`}
              aria-label={`Decrease ${drug.name} dose by one step`}
            >
              −
            </button>
            <input
              id={`dose-${props.id}`}
              class="dose-entry"
              type="number"
              min={0}
              max={ceilingShown}
              step={stepShown}
              value={draft ?? String(doseShown)}
              aria-label={`${drug.name} dose in ${unitShown}`}
              onInput={(e) => setDraft((e.target as HTMLInputElement).value)}
              onBlur={() => setDraft(null)}
              onChange={(e) => {
                const el = e.target as HTMLInputElement;
                const typed = Number(el.value);
                if (el.value.trim() === '' || !Number.isFinite(typed)) {
                  setDraft(null);
                  return;
                }
                // Typing is how a dose is actually entered on a pump, so the box is the authority on
                // what the learner meant; it is only clamped to the range in force, and the box is
                // rewritten so a clamped entry is visibly clamped rather than silently.
                const clamped = Math.min(ceilingShown, Math.max(0, typed));
                setDraft(clamped === typed ? null : String(clamped));
                setDose(readoutToDose(drug, clamped, weight, units));
              }}
            />
            <span class="tiny muted">{unitShown}</span>
            <button
              type="button"
              class="btn tiny step"
              onClick={() => setDose(Math.min(ceiling, dose + drug.doseRange.step))}
              title={`Up one step (${stepShown} ${unitShown})`}
              aria-label={`Increase ${drug.name} dose by one step`}
            >
              +
            </button>
          </span>
          <input
            class="dose-slider"
            type="range"
            min={0}
            max={SLIDER_STEPS}
            step={1}
            value={sliderPosition(doseShown, ceilingShown, taper)}
            aria-label={`${drug.name} dose slider, ${unitShown}`}
            aria-valuetext={`${doseShown} ${unitShown}`}
            // The track has a thousand positions so that a square-law mapping can still reach
            // every dose. A keyboard user arrowing along it would otherwise move a thousandth of
            // the range at a time — at the bottom of the track, less than the drug's own step, so
            // several presses in a row would change nothing. The keys move by the step instead,
            // which is what the plus and minus buttons beside the box do.
            onKeyDown={(e) => {
              const k = e.key;
              const step = drug.doseRange.step;
              const page = step * 10;
              const next =
                k === 'ArrowRight' || k === 'ArrowUp'
                  ? dose + step
                  : k === 'ArrowLeft' || k === 'ArrowDown'
                    ? dose - step
                    : k === 'PageUp'
                      ? dose + page
                      : k === 'PageDown'
                        ? dose - page
                        : k === 'Home'
                          ? 0
                          : k === 'End'
                            ? ceiling
                            : null;
              if (next === null) return;
              e.preventDefault();
              setDose(Math.min(ceiling, Math.max(0, next)));
            }}
            onInput={(e) =>
              setDose(
                readoutToDose(
                  drug,
                  sliderDose(Number((e.target as HTMLInputElement).value), ceilingShown, stepShown, taper),
                  weight,
                  units,
                ),
              )
            }
          />
          {/* The track is square-law, so say where it is. Four marks make that visible without a
              sentence about it, and they are the doses the thumb lands on at quarter travel. */}
          <div class="dose-scale tiny muted" aria-hidden="true">
            {[0, 0.25, 0.5, 0.75, 1].map((p) => (
              // Two significant figures: this is a scale, not a readout, and 90 reads where 90.4
              // only distracts. The box above is where an exact number goes.
              <span key={p}>{Number(sliderDose(p * SLIDER_STEPS, ceilingShown, stepShown, taper).toPrecision(2))}</span>
            ))}
          </div>
          <span class="tiny muted">
            0 – {ceilingShown} {unitShown} ·{' '}
            {institutional
              ? extended
                ? `extended range, above the ${institutional.institution} maximum of ${
                    doseReadout(drug, institutional.max, weight, units).primary.text
                  } ${doseReadout(drug, institutional.max, weight, units).primary.unit}`
                : `${institutional.institution} maximum (${institutional.source})`
              : drug.doseRange.rangeNote
                ? firstSentence(drug.doseRange.rangeNote)
                : // Why no institutional maximum has been entered is said once, under the list of
                  // pumps, rather than five times over. The word here still marks what the range is.
                  'educational range'}
            {drug.doseRange.rangeNote && !institutional && rest(drug.doseRange.rangeNote) && (
              // The whole provenance belongs on the page, not in a tooltip, but it is four lines of
              // it and the control is read far more often than the provenance is.
              <details class="ceiling-note">
                <summary>Where this ceiling comes from</summary>
                <p>{drug.doseRange.rangeNote}</p>
              </details>
            )}
          </span>
        </span>
      </div>

      {(pump.on || effectLevel > 0.0001) && <Receptors id={props.id} activity={atSite} />}

      {pump.on && effectLevel > 0 && Math.abs(effectLevel - dose * renalFactor) / Math.max(dose, 1e-9) > 0.05 && (
        <div class="tiny muted">
          Effect site is at {doseReadout(drug, effectLevel, weight, units).primary.text} {readout.primary.unit} and
          still moving towards {doseReadout(drug, dose * renalFactor, weight, units).primary.text}
          {renalFactor > 1.01 && (
            <>
              {' '}
              — this patient clears {drug.name.toLowerCase()} slowly, so the same infusion settles at{' '}
              {renalFactor.toFixed(1)}× the level it would reach in a normal kidney
            </>
          )}
          .
        </div>
      )}

      {showMech && (
        <details class="more" open>
          <summary>{drug.name} mechanism</summary>
          <p class="small">{content.summary}</p>
          <ul class="tight small">
            {(Object.entries(content.receptorNotes) as Array<[Receptor, string]>).map(([r, note]) => (
              <li key={r}>
                <strong>{RECEPTOR_LABEL[r]}</strong> — {note}
              </li>
            ))}
          </ul>
          <p class="small muted">{drug.pk.note}</p>
          {content.doseDependence && <p class="small">{content.doseDependence}</p>}
        </details>
      )}
    </div>
  );
}
