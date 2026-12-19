// The receptor profile, drawn rather than described.
//
// Every curve here is the Hill function the engine actually evaluates, read straight out of the
// EC50, Hill coefficient and Emax in pharmacology.ts. A sentence saying "mostly α₁ with some β₁"
// hides the dose dependence, which is the entire point of adrenaline.

import { DRUGS, receptorEffect } from '../engine/pharmacology';
import { RECEPTOR_LABEL, RECEPTORS, type DrugId, type Receptor } from '../engine/types';

const COLOUR: Record<Receptor, string> = {
  a1: 'var(--dr-phe)',
  a2: 'var(--dr-dob)',
  b1: 'var(--dr-ne)',
  b2: 'var(--dr-epi)',
  v1: 'var(--dr-vaso)',
  pde3: 'var(--dr-mil)',
};

export function DoseOccupancy(props: { id: DrugId; currentDose?: number; height?: number }) {
  const drug = DRUGS[props.id];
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
          <text key={v} x={pad.l - 4} y={y(v) + 3} text-anchor="end" font-size="9" fill="var(--ink-faint)">
            {v * 100}
          </text>
        ))}
        {[0, max / 2, max].map((d) => (
          <text key={d} x={x(d)} y={H - pad.b + 12} text-anchor="middle" font-size="9" fill="var(--ink-faint)">
            {Number(d.toFixed(3))}
          </text>
        ))}
        <text x={pad.l} y={H - 2} font-size="9" fill="var(--ink-faint)">
          dose, {drug.doseUnit} · activation, %
        </text>
        {active.map((r) => {
          const pts: string[] = [];
          for (let i = 0; i <= steps; i++) {
            const dose = (max * i) / steps;
            pts.push(`${i === 0 ? 'M' : 'L'}${x(dose).toFixed(1)} ${y(receptorEffect(drug.receptors[r], dose)).toFixed(1)}`);
          }
          return <path key={r} d={pts.join(' ')} fill="none" stroke={COLOUR[r]} stroke-width="1.8" />;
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
            <span class="swatch" style={`background:${COLOUR[r]}`} />
            {RECEPTOR_LABEL[r]}
          </li>
        ))}
      </ul>
    </div>
  );
}
