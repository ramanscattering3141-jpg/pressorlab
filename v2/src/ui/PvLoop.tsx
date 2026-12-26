// The left ventricular pressure–volume loop.
//
// This is not an illustration. The corners of the loop are the numbers the solver used on this
// tick: end-diastolic volume, the volume-axis intercept and end-systolic elastance of the
// end-systolic pressure–volume relation, the effective arterial elastance, and the exponential
// end-diastolic relation with whatever diastolic stiffness the patient currently has, septal
// loading included. Change contractility, afterload or filling in the simulator and the loop moves
// because the model moved.
//
// Reading a loop this way (Ees as the slope of the ESPVR, Ea as the negative slope from the
// end-diastolic volume to the end-systolic point, the area inside as stroke work) follows the
// pressure–volume framework set out by Suga and Sagawa and reviewed for clinical use by
// Burkhoff, Mirsky and Suga (2005).

import { CARD, CIRC } from '../engine/config';
import { diastolicPressure } from '../engine/circulation';
import type { Frame } from '../engine/simulate';

export function PvLoop(props: { frame: Frame; height?: number }) {
  const h = props.frame.haemo;
  const ees = props.frame.effective.lvEes;
  const ea = h.arterialElastance;
  const v0 = CIRC.lvV0.value;
  const edv = h.lvEdv;
  const esv = Math.max(v0 + 1, edv - h.strokeVolume);
  const stiffness = props.frame.effective.lvStiffness * h.septalLoad;
  const pEs = ees * (esv - v0);
  const pEd = diastolicPressure(edv, CIRC.lvEdpvrP0.value, CIRC.lvEdpvrK.value, CIRC.lvV0Diastolic.value, stiffness);

  const W = 320;
  const H = props.height ?? 240;
  const pad = { l: 38, r: 10, t: 12, b: 28 };
  const vMax = Math.max(220, edv + 40);
  const pMax = Math.max(160, pEs + 30);
  const x = (v: number) => pad.l + (v / vMax) * (W - pad.l - pad.r);
  const y = (p: number) => H - pad.b - (p / pMax) * (H - pad.t - pad.b);

  // The loop: fill along the end-diastolic relation, isovolumic contraction, ejection to the
  // end-systolic point, isovolumic relaxation.
  const fillPts: string[] = [];
  for (let v = esv; v <= edv; v += (edv - esv) / 24 || 1) {
    fillPts.push(`${x(v).toFixed(1)} ${y(diastolicPressure(v, CIRC.lvEdpvrP0.value, CIRC.lvEdpvrK.value, CIRC.lvV0Diastolic.value, stiffness)).toFixed(1)}`);
  }
  const loop = [
    `M${fillPts[0]}`,
    ...fillPts.slice(1).map((p) => `L${p}`),
    `L${x(edv).toFixed(1)} ${y(pEd).toFixed(1)}`,
    `L${x(edv).toFixed(1)} ${y(Math.max(pEs * 0.75, pEd)).toFixed(1)}`,
    `L${x(esv).toFixed(1)} ${y(pEs).toFixed(1)}`,
    `L${x(esv).toFixed(1)} ${y(diastolicPressure(esv, CIRC.lvEdpvrP0.value, CIRC.lvEdpvrK.value, CIRC.lvV0Diastolic.value, stiffness)).toFixed(1)}`,
    'Z',
  ].join(' ');

  // ESPVR from the intercept through the end-systolic point and on.
  const espvrEnd = Math.min(vMax, v0 + pMax / ees);
  // Ea line: from the end-diastolic volume on the volume axis to the end-systolic point.
  const edPressures: string[] = [];
  for (let v = CIRC.lvV0Diastolic.value; v <= vMax; v += 8) {
    const p = diastolicPressure(v, CIRC.lvEdpvrP0.value, CIRC.lvEdpvrK.value, CIRC.lvV0Diastolic.value, stiffness);
    if (p > pMax) break;
    edPressures.push(`${edPressures.length === 0 ? 'M' : 'L'}${x(v).toFixed(1)} ${y(p).toFixed(1)}`);
  }

  return (
    <div class="pvloop">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Left ventricular pressure-volume loop" style="width:100%;height:auto">
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="var(--line)" />
        <line x1={pad.l} x2={pad.l} y1={pad.t} y2={H - pad.b} stroke="var(--line)" />
        {[0, 50, 100, 150].filter((p) => p <= pMax).map((p) => (
          <g key={p}>
            <line x1={pad.l} x2={W - pad.r} y1={y(p)} y2={y(p)} stroke="var(--line)" stroke-dasharray="2 4" opacity="0.5" />
            <text x={pad.l - 5} y={y(p) + 3} text-anchor="end" font-size="8" fill="var(--ink-faint)">
              {p}
            </text>
          </g>
        ))}
        {[0, 100, 200].filter((v) => v <= vMax).map((v) => (
          <text key={v} x={x(v)} y={H - pad.b + 11} text-anchor="middle" font-size="8" fill="var(--ink-faint)">
            {v}
          </text>
        ))}
        <text x={pad.l} y={H - 4} font-size="8" fill="var(--ink-faint)">
          volume, mL (horizontal) · pressure, mmHg (vertical)
        </text>

        {/* ESPVR: slope Ees */}
        <line x1={x(v0)} y1={y(0)} x2={x(espvrEnd)} y2={y(ees * (espvrEnd - v0))} stroke="var(--accent)" stroke-width="1.2" />
        <text x={x(espvrEnd) + 4} y={y(ees * (espvrEnd - v0)) + 9} font-size="8" fill="var(--accent)">
          ESPVR · Ees {ees.toFixed(2)}
        </text>

        {/* EDPVR */}
        <path d={edPressures.join(' ')} fill="none" stroke="var(--ink-faint)" stroke-width="1.1" />

        {/* Ea line */}
        <line x1={x(edv)} y1={y(0)} x2={x(esv)} y2={y(pEs)} stroke="var(--warn)" stroke-width="1" stroke-dasharray="4 3" />
        <text x={x(edv) + 2} y={y(0) - 4} font-size="8" fill="var(--warn)">
          Ea {ea.toFixed(2)}
        </text>

        <path d={loop} fill="var(--accent)" fill-opacity="0.1" stroke="var(--accent)" stroke-width="1.6" />
        <circle cx={x(esv)} cy={y(pEs)} r="2.6" fill="var(--accent)" />
        <circle cx={x(edv)} cy={y(pEd)} r="2.6" fill="var(--ink-faint)" />
      </svg>
      {/* The ejection fraction printed below is understated in an underfilled ventricle, for two
          reasons set out in the model page's limitations: the volume-axis intercept is fixed, so it
          weighs more as the chamber empties, and the baroreflex has no inotropic limb, so a patient
          below the set point gets no extra contractility. The caveat belongs where the number is,
          not only in the limitations list. The threshold is a display choice, not a model value:
          it marks the point where the chamber is clearly small for this model's reference. */}
      {edv < CARD.referenceLvEdv.value * 0.85 && (
        <p class="caption note">
          This ventricle is underfilled, and the ejection fraction below reads lower than it should.
          The intercept is fixed, so it weighs more as the chamber empties, and the baroreflex here
          raises rate and vascular tone but never contractility. Read the direction, not the figure.
        </p>
      )}
      <p class="caption">
        End-diastolic volume {edv.toFixed(0)} mL, end-systolic volume {esv.toFixed(0)} mL, stroke volume{' '}
        {h.strokeVolume.toFixed(0)} mL, ejection fraction {((h.strokeVolume / edv) * 100).toFixed(0)}%. Ea/Ees{' '}
        {(ea / ees).toFixed(2)} &mdash; near 1.0 the ventricle hands over the most stroke work it can; it works most
        economically at a ratio well below that, because past there each extra unit of work costs more oxygen than the
        last. Above about 1.5 it is afterload-mismatched: far past the point of best economy, with
        roughly a third of the stroke volume it had at a dilated tone already gone. The loss does not
        accelerate from there &mdash; in this model, as in Sunagawa&rsquo;s algebra, each further rise in
        afterload costs a little less stroke volume than the one before, because the one before has
        already taken it.
      </p>
    </div>
  );
}
