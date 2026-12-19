// "Before you prescribe": the reference a learner reads before touching a pump, and the same
// reference reachable from each drug row once the clock is running.
//
// Every section is assembled from content that already exists and is already cited — the drug
// pages, the guideline statements, the concentrations and dose ranges in pharmacology.ts, and the
// engine's own receptor curves. Nothing clinical is written here.

import { useState } from 'preact/hooks';
import { DRUGS } from '../engine/pharmacology';
import { activeCeiling, useExtendedRange } from './ceilings';
import { doseReadout, useDoseUnits } from './units';
import { DRUG_CONTENT } from '../content/drugs';
import { guidelinesByDrug } from '../content/evidence';
import { RECEPTOR_LABEL, type DrugId } from '../engine/types';
import { DoseOccupancy } from './DoseOccupancy';
import { Pill, RefLink } from './kit';

function Fold(props: { title: string; open?: boolean; children: preact.ComponentChildren }) {
  const [open, setOpen] = useState(props.open ?? false);
  return (
    <div class="fold">
      <button type="button" class="fold-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span class="fold-chevron">{open ? '▾' : '▸'}</span>
        {props.title}
      </button>
      {open && <div class="fold-body">{props.children}</div>}
    </div>
  );
}

/**
 * What this drug would be expected to do in THIS patient, phrased as a hypothesis.
 *
 * It is built from the receptor vector and the patient's own parameters, never from a lookup of
 * drug to outcome, and it is deliberately written as something to test rather than an answer. The
 * monitor settles the question.
 */
function expectationsFor(id: DrugId, lvContractility: number, arterialTone: number): string[] {
  const r = DRUGS[id].receptors;
  const out: string[] = [];
  const weakVentricle = lvContractility < 1.6;
  const vasoplegic = arterialTone < 0.8;
  if ((r.a1?.emax ?? 0) > 0.3 || (r.v1?.emax ?? 0) > 0.3) {
    out.push(
      vasoplegic
        ? 'Arteriolar constriction in a bed that has lost its tone: expect the mean pressure to move a long way for a small dose.'
        : 'Arteriolar constriction in a bed whose tone is already high: expect less pressure per unit dose, and more cost.',
    );
    out.push('Venous constriction as well, so expect the filling pressures to rise even though no fluid was given.');
  }
  if ((r.b1?.emax ?? 0) > 0.2 || (r.pde3?.emax ?? 0) > 0.2) {
    out.push(
      weakVentricle
        ? 'Added contractility in a ventricle that has little: this is where an inotrope buys the most, so expect stroke volume and mixed venous saturation to move together.'
        : 'Added contractility in a ventricle that is already working: expect less stroke volume than you would in a failing heart, and more heart rate.',
    );
  }
  if ((r.b2?.emax ?? 0) > 0.1) {
    out.push('β₂ activity, so expect the lactate to rise without that meaning the perfusion got worse. Read it with the mixed venous saturation.');
  }
  if ((r.a1?.emax ?? 0) > 0.3 && weakVentricle) {
    out.push('A hypothesis worth testing: in this ventricle, does the pressure you gain cost you more flow than it buys?');
  }
  return out;
}

export function KnowledgeBase(props: {
  drugs: DrugId[];
  lvContractility: number;
  arterialTone: number;
  weightKg: number;
  /** Doses currently running, so the occupancy curve can show where the patient is. */
  doses?: Partial<Record<DrugId, number>>;
  /** When set, only this drug is shown — the reference drawer opened from a pump. */
  only?: DrugId;
}) {
  const ids = props.only ? [props.only] : props.drugs;
  const units = useDoseUnits();
  const extended = useExtendedRange();
  return (
    <div class="kb">
      {ids.map((id) => {
        const drug = DRUGS[id];
        const c = DRUG_CONTENT[id];
        const guidelines = guidelinesByDrug(id);
        return (
          <div class="kb-drug" key={id}>
            <h3 style={`color: var(--dr-${drug.short.toLowerCase().slice(0, 4)}-text, var(--ink))`}>
              {drug.name}
              {drug.altName && <small> · {drug.altName}</small>}
            </h3>
            <p class="small">{c.summary}</p>

            <Fold title="What it is" open>
              <DoseOccupancy id={id} currentDose={props.doses?.[id]} weightKg={props.weightKg} />
              <ul class="tight small">
                {Object.entries(c.receptorNotes).map(([r, note]) => (
                  <li key={r}>
                    <strong>{RECEPTOR_LABEL[r as keyof typeof RECEPTOR_LABEL]}.</strong> {note}
                  </li>
                ))}
              </ul>
              {c.doseDependence && <p class="small">{c.doseDependence}</p>}
            </Fold>

            <Fold title="What it should do in this patient">
              <ul class="tight small">
                {expectationsFor(id, props.lvContractility, props.arterialTone).map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              <p class="note">
                These are hypotheses, generated from the receptor profile and this patient&rsquo;s parameters. They are
                not the answer: the monitor is. If what happens differs from this, that difference is the lesson.
              </p>
            </Fold>

            <Fold title="Indications and what the guidelines say">
              <ul class="tight small">
                {c.indications.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
              {guidelines.map((g) => (
                <p class="small" key={g.number}>
                  <Pill kind={g.strength === 'strong' ? 'strong' : 'soft'}>{g.strength}</Pill> {g.text}{' '}
                  <RefLink id={g.refId} short />
                </p>
              ))}
            </Fold>

            <Fold title="Cautions and contraindications">
              <ul class="tight small">
                {c.adverse.map((a) => (
                  <li key={a}>{a}</li>
                ))}
                {c.limitations.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </Fold>

            <Fold title="How it is made up and run">
              <ul class="tight small">
                <li>
                  Concentrations in this simulator: {drug.concentrations.map((x) => x.label).join('; ')}. These are
                  teaching defaults, not one institution&rsquo;s protocol — units differ, and the delivered dose is
                  what matters, not the bag.
                </li>
                <li>
                  {/* This used to print the bare numbers in the engine's unit and no unit at all:
                      "Usual starting dose 0.05; the range here runs to 2." */}
                  Usual starting dose{' '}
                  {doseReadout(drug, drug.doseRange.typicalStart, props.weightKg, units).primary.text}{' '}
                  {doseReadout(drug, drug.doseRange.typicalStart, props.weightKg, units).primary.unit}
                  {doseReadout(drug, drug.doseRange.typicalStart, props.weightKg, units).secondary && (
                    <span class="muted">
                      {' '}
                      ({doseReadout(drug, drug.doseRange.typicalStart, props.weightKg, units).secondary!.text}{' '}
                      {doseReadout(drug, drug.doseRange.typicalStart, props.weightKg, units).secondary!.unit})
                    </span>
                  )}
                  ; the range here runs to{' '}
                  {doseReadout(drug, activeCeiling(drug, extended), props.weightKg, units).primary.text}{' '}
                  {doseReadout(drug, activeCeiling(drug, extended), props.weightKg, units).primary.unit}.
                </li>
                <li>
                  Titrated against a haemodynamic target. Effect-site equilibration in this model has a half-time of
                  about {(Math.log(2) / drug.pk.ke0).toFixed(1)} minutes, so a change takes several times that to show
                  its full effect, and the same to wash out.
                </li>
                {drug.loading && <li>Loading infusion: {drug.loading.note}</li>}
              </ul>
            </Fold>

            <Fold title="What to watch">
              <p class="small">
                <strong>Working:</strong>{' '}
                {(drug.receptors.b1?.emax ?? 0) > 0.2 || (drug.receptors.pde3?.emax ?? 0) > 0.2
                  ? 'stroke volume and cardiac index rising, mixed venous saturation rising, filling pressures falling.'
                  : 'mean arterial pressure reaching the case target, and lactate and mixed venous saturation moving with it rather than against it.'}
              </p>
              <p class="small">
                <strong>Costing too much:</strong>{' '}
                {(drug.receptors.a1?.emax ?? 0) > 0.3 || (drug.receptors.v1?.emax ?? 0) > 0.3
                  ? 'cardiac output or mixed venous saturation falling while the pressure rises, filling pressures and lung water climbing, the ischaemia index rising.'
                  : 'heart rate climbing faster than output, the arrhythmia index rising, mean pressure falling away from the target.'}
              </p>
            </Fold>
          </div>
        );
      })}
    </div>
  );
}
