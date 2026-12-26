// Trends. Small multiples rather than one chart with five axes: each variable keeps its own scale,
// and the dashed line is the value this patient started with, so the comparison with baseline is
// always on screen.

import { useState } from 'preact/hooks';
import type { TrendPoint } from '../store';
import { clockText } from './kit';

/** Something that was done, drawn on the time axis so a change can be read against its cause. */
export interface TrendMarker {
  t: number;
  label: string;
}

export interface SeriesSpec {
  key: keyof Omit<TrendPoint, 't'>;
  label: string;
  unit: string;
  /** The stroke on the chart, where the bar is 3:1. */
  colour: string;
  /**
   * The same channel, dark enough to be read as a number in the legend. The chart strokes are
   * tuned against the dark monitor and were being used for the readout as well, on a white card.
   */
  textColour: string;
  dp: number;
  /**
   * The narrowest window the y-axis may show, in the channel's own units.
   *
   * Without one the axis fits itself to whatever the line did, so a patient whose pressure never
   * moved gets an 83-87 mmHg axis and a line that wanders across it. The picture then says
   * something happened when the numbers underneath say nothing did. Each figure here is roughly
   * the amount of change in that channel that would be worth a second look at the bedside, so a
   * movement smaller than that draws as the small movement it is.
   */
  minSpan: number;
}

export const SERIES: SeriesSpec[] = [
  { key: 'map', label: 'MAP', unit: 'mmHg', colour: 'var(--trace-art)', textColour: 'var(--trace-art-text)', dp: 0, minSpan: 20 },
  { key: 'hr', label: 'Heart rate', unit: '/min', colour: 'var(--trace-hr)', textColour: 'var(--trace-hr-text)', dp: 0, minSpan: 20 },
  { key: 'co', label: 'Cardiac output', unit: 'L/min', colour: 'var(--trace-co)', textColour: 'var(--trace-co-text)', dp: 1, minSpan: 2 },
  { key: 'svr', label: 'SVR', unit: 'dyn·s·cm⁻⁵', colour: 'var(--trace-svr)', textColour: 'var(--trace-svr-text)', dp: 0, minSpan: 400 },
  { key: 'sv', label: 'Stroke volume', unit: 'mL', colour: 'var(--trace-sv)', textColour: 'var(--trace-sv-text)', dp: 0, minSpan: 20 },
  { key: 'cvp', label: 'CVP', unit: 'mmHg', colour: 'var(--trace-cvp)', textColour: 'var(--trace-cvp-text)', dp: 1, minSpan: 6 },
  { key: 'wedge', label: 'PAOP', unit: 'mmHg', colour: 'var(--dr-mil)', textColour: 'var(--dr-mil-text)', dp: 1, minSpan: 8 },
  { key: 'lactate', label: 'Lactate', unit: 'mmol/L', colour: 'var(--bad)', textColour: 'var(--bad)', dp: 1, minSpan: 2 },
  { key: 'svo2', label: 'SvO₂', unit: '%', colour: 'var(--dr-vaso)', textColour: 'var(--dr-vaso-text)', dp: 0, minSpan: 15 },
];

/**
 * The y-axis window for one chart: the values it has to contain, padded, and never narrower than
 * the channel's `minSpan`.
 *
 * Fitting the axis to the data alone made a patient who never changed look as though they had:
 * a dead-flat 85 mmHg drew against an 83-87 axis, so the line wandered across the whole picture
 * while the numbers underneath said +0. A floor on the span makes a small change draw small.
 */
export function yWindow(values: number[], spec: Pick<SeriesSpec, 'minSpan'>): { lo: number; hi: number } {
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const pad = Math.max((hi - lo) * 0.15, Math.abs(hi) * 0.02 + 0.1);
  lo -= pad;
  hi += pad;
  if (hi - lo < spec.minSpan) {
    const mid = (hi + lo) / 2;
    lo = mid - spec.minSpan / 2;
    hi = mid + spec.minSpan / 2;
    // None of these channels goes negative, and an axis that starts below zero wastes the half of
    // the picture nothing can ever be drawn in. Slide the window up instead of widening it again.
    if (lo < 0) {
      hi -= lo;
      lo = 0;
    }
  }
  return { lo, hi };
}

function describe(points: TrendPoint[], spec: SeriesSpec, baseline?: number): string {
  // The sentence a screen reader gets instead of the picture. It says the same thing the picture
  // says: where it started, where it is, and which way it went.
  const vals = points.map((p) => p[spec.key]);
  const first = vals[0];
  const last = vals[vals.length - 1];
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const direction = Math.abs(last - first) < Math.max(0.05, Math.abs(first) * 0.01) ? 'unchanged' : last > first ? 'risen' : 'fallen';
  const base = baseline === undefined ? '' : ` This patient started at ${baseline.toFixed(spec.dp)}.`;
  return (
    `${spec.label}, ${spec.unit}. Over ${clockText(points[points.length - 1].t - points[0].t)} it has ${direction}` +
    ` from ${first.toFixed(spec.dp)} to ${last.toFixed(spec.dp)}, ranging between ${lo.toFixed(spec.dp)} and ${hi.toFixed(spec.dp)}.${base}`
  );
}

function Spark(props: { points: TrendPoint[]; spec: SeriesSpec; baseline?: number; markers?: TrendMarker[] }) {
  const { spec } = props;
  const [scrub, setScrub] = useState<number | null>(null);
  const vals = props.points.map((p) => p[spec.key]);
  // Room on the left for the scale and underneath for the clock: a chart without an axis is a
  // shape, and a shape cannot be read off.
  const padLeft = 34;
  const padBottom = 14;
  const w = 300;
  const h = 86;
  const plotW = w - padLeft;
  const plotH = h - padBottom;
  if (vals.length < 2) {
    return (
      <div>
        <div class="tiny muted">{spec.label}</div>
        <div class="tiny muted">collecting…</div>
      </div>
    );
  }
  const { lo, hi } = yWindow(props.baseline === undefined ? vals : [...vals, props.baseline], spec);
  const t0 = props.points[0].t;
  const t1 = props.points[props.points.length - 1].t;
  const span = Math.max(1, t1 - t0);
  const x = (t: number) => padLeft + ((t - t0) / span) * plotW;
  const y = (v: number) => plotH - ((v - lo) / (hi - lo)) * plotH;
  const d = props.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)} ${y(p[spec.key]).toFixed(1)}`).join(' ');
  const last = vals[vals.length - 1];

  const at = (clientFraction: number) => {
    const t = t0 + clientFraction * span;
    let best = props.points[0];
    for (const p of props.points) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    return best;
  };
  const point = scrub === null ? null : at(scrub);

  return (
    <figure class="trend">
      <div class="row tiny" style="gap:6px; justify-content:space-between">
        <span>
          <span class="swatch" style={`background:${spec.colour}`} /> {spec.label}
        </span>
        <span class="num" style={`color:${spec.textColour}; font-weight:650`}>
          {(point ? point[spec.key] : last).toFixed(spec.dp)} <span class="muted">{spec.unit}</span>
          {point && <span class="muted"> at {clockText(point.t)}</span>}
        </span>
      </div>
      <svg
        class="chart"
        viewBox={`0 0 ${w} ${h}`}
        style="height:86px"
        role="img"
        aria-label={describe(props.points, spec, props.baseline)}
        onPointerMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const f = (e.clientX - r.left) / r.width;
          const inPlot = (f * w - padLeft) / plotW;
          setScrub(Math.max(0, Math.min(1, inPlot)));
        }}
        onPointerLeave={() => setScrub(null)}
      >
        {/* Scale. Two labels and their rules: the range the line is drawn against, in its units. */}
        <line x1={padLeft} x2={padLeft} y1="0" y2={plotH} stroke="var(--line)" stroke-width="1" vector-effect="non-scaling-stroke" />
        <line x1={padLeft} x2={w} y1={plotH} y2={plotH} stroke="var(--line)" stroke-width="1" vector-effect="non-scaling-stroke" />
        <text x={padLeft - 4} y="8" class="axis" text-anchor="end">
          {hi.toFixed(spec.dp)}
        </text>
        <text x={padLeft - 4} y={plotH} class="axis" text-anchor="end">
          {lo.toFixed(spec.dp)}
        </text>
        <text x={padLeft} y={h - 3} class="axis">
          {clockText(t0)}
        </text>
        <text x={w} y={h - 3} class="axis" text-anchor="end">
          {clockText(t1)}
        </text>

        {props.baseline !== undefined && (
          <line
            x1={padLeft}
            x2={w}
            y1={y(props.baseline)}
            y2={y(props.baseline)}
            stroke="var(--ink-faint)"
            stroke-width="1"
            stroke-dasharray="3 3"
            vector-effect="non-scaling-stroke"
          />
        )}

        {/* What was done, on the same axis as what happened. */}
        {(props.markers ?? [])
          .filter((m) => m.t >= t0 && m.t <= t1)
          .map((m) => (
            <g key={`${m.t}-${m.label}`}>
              <line
                x1={x(m.t)}
                x2={x(m.t)}
                y1="0"
                y2={plotH}
                stroke="var(--ink-faint)"
                stroke-width="1"
                stroke-dasharray="1 3"
                vector-effect="non-scaling-stroke"
              />
              <title>{`${clockText(m.t)} — ${m.label}`}</title>
            </g>
          ))}

        <path d={d} fill="none" stroke={spec.colour} stroke-width="1.6" vector-effect="non-scaling-stroke" />

        {point && (
          <g>
            <line x1={x(point.t)} x2={x(point.t)} y1="0" y2={plotH} stroke={spec.colour} stroke-width="1" vector-effect="non-scaling-stroke" />
            <circle cx={x(point.t)} cy={y(point[spec.key])} r="2.5" fill={spec.colour} />
          </g>
        )}
      </svg>
      <figcaption class="tiny muted num">
        {props.baseline !== undefined && (
          <>
            baseline {props.baseline.toFixed(spec.dp)} · now {last.toFixed(spec.dp)} (
            {last - props.baseline >= 0 ? '+' : '−'}
            {Math.abs(last - props.baseline).toFixed(spec.dp)})
          </>
        )}
      </figcaption>
    </figure>
  );
}

export function TrendChart(props: {
  trend: TrendPoint[];
  baseline?: Partial<Record<SeriesSpec['key'], number>>;
  keys?: SeriesSpec['key'][];
  markers?: TrendMarker[];
}) {
  const specs = props.keys ? SERIES.filter((s) => props.keys!.includes(s.key)) : SERIES;
  const span = props.trend.length > 1 ? props.trend[props.trend.length - 1].t - props.trend[0].t : 0;
  return (
    <div class="stack" style="gap:8px">
      <div class="grid3">
        {specs.map((s) => (
          <Spark key={s.key} points={props.trend} spec={s} baseline={props.baseline?.[s.key]} markers={props.markers} />
        ))}
      </div>
      <div class="tiny muted">
        Window {clockText(span)} · dashed line is this patient's starting value · dotted verticals are what
        was done · hover or drag across a chart to read a value off it
      </div>
    </div>
  );
}
