// The receptor profile, drawn rather than described.
//
// Every curve here is the Hill function the engine actually evaluates, read straight out of the
// EC50, Hill coefficient and Emax in pharmacology.ts. A sentence saying "mostly α₁ with some β₁"
// hides the dose dependence, which is the entire point of adrenaline.

import { DRUGS, receptorEffect } from '../engine/pharmacology';
import { RECEPTOR_LABEL, RECEPTORS, type DrugId, type Receptor } from '../engine/types';
import { displayUnit, toDisplayDose, useDoseUnits } from './units';

const COLOUR: Record<Receptor, string> = {
  a1: 'var(--dr-phe)',
  a2: 'var(--dr-dob)',
  b1: 'var(--dr-ne)',
  b2: 'var(--dr-epi)',
  v1: 'var(--dr-vaso)',
  pde3: 'var(--dr-mil)',
};

/**
 * A dash pattern per receptor, so the curves are told apart without colour. Six curves never
 * appear at once — no drug in this model touches more than four receptors — but the patterns are
 * fixed per receptor rather than per position, so α₁ looks the same on every drug's chart.
 */
const DASH: Record<Receptor, string> = {
  a1: '',
  a2: '2 3',
  b1: '7 3',
  b2: '1 3',
  v1: '9 3 2 3',
  pde3: '4 2 1 2',
};

export function DoseOccupancy(props: { id: DrugId; currentDose?: number; height?: number; weightKg: number }) {
  const drug = DRUGS[props.id];
  // The curves are drawn in the engine's own unit, because that is what the Hill functions take.
  // Only the axis is relabelled, so the chart reads in the same unit as the pump beside it.
  const units = useDoseUnits();
  const max = drug.doseRange.max;
  const W = 300;
  const H = props.height ?? 130;
  const pad = { l: 30, r: 8, t: 10, b: 22 };
  const x = (dose: number) => pad.l + (dose / max) * (W - pad.l - pad.r);
  const y = (level: number) => H - pad.b - level * (H - pad.t - pad.b);

  const active = RECEPTORS.filter((r) => (drug.receptors[r]?.emax ?? 0) > 0);
  const steps = 60;

  return (
    <div class="occupancy">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Receptor activation against dose for ${drug.name}`} style="width:100%;height:auto">
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="var(--line)" />
        <line x1={pad.l} x2={pad.l} y1={pad.t} y2={H - pad.b} stroke="var(--line)" />
        {[0, 0.5, 1].map((v) => (
          <text key={v} x={pad.l - 4} y={y(v) + 3} text-anchor="end" font-size="11" fill="var(--ink-faint)">
            {v * 100}
          </text>
        ))}
        {[0, max / 2, max].map((d) => (
          <text key={d} x={x(d)} y={H - pad.b + 12} text-anchor="middle" font-size="11" fill="var(--ink-faint)">
            {Number(toDisplayDose(drug, d, props.weightKg, units).toPrecision(3))}
          </text>
        ))}
        <text x={pad.l} y={H - 2} font-size="11" fill="var(--ink-faint)">
          dose, {displayUnit(drug, units)} · activation, %
        </text>
        {active.map((r) => {
          const pts: string[] = [];
          for (let i = 0; i <= steps; i++) {
            const dose = (max * i) / steps;
            pts.push(`${i === 0 ? 'M' : 'L'}${x(dose).toFixed(1)} ${y(receptorEffect(drug.receptors[r], dose)).toFixed(1)}`);
          }
          const end = receptorEffect(drug.receptors[r], max);
          return (
            <g key={r}>
              <path d={pts.join(' ')} fill="none" stroke={COLOUR[r]} stroke-width="1.8" stroke-dasharray={DASH[r] || undefined} />
              {/* The curve says which receptor it is at the point where it ends, so the key is a
                  convenience rather than the only way to read the chart. */}
              <text x={x(max) - 2} y={y(end) - 4} text-anchor="end" font-size="11" fill={COLOUR[r]}>
                {RECEPTOR_LABEL[r]}
              </text>
            </g>
          );
        })}
        {props.currentDose !== undefined && props.currentDose > 0 && (
          <line
            x1={x(Math.min(max, props.currentDose))}
            x2={x(Math.min(max, props.currentDose))}
            y1={pad.t}
            y2={H - pad.b}
            stroke="var(--ink)"
            stroke-dasharray="3 3"
            stroke-width="1"
          />
        )}
      </svg>
      <ul class="occupancy-key">
        {active.map((r) => (
          <li key={r}>
            <svg width="26" height="8" aria-hidden="true" class="key-line">
              <line x1="0" x2="26" y1="4" y2="4" stroke={COLOUR[r]} stroke-width="2" stroke-dasharray={DASH[r] || undefined} />
            </svg>
            {RECEPTOR_LABEL[r]}
          </li>
        ))}
      </ul>
    </div>
  );
}
