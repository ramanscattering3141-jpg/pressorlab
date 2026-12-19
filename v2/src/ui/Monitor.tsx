// The patient monitor. It displays what the engine calculated and nothing else.
//
// Three things make this version 2 rather than version 1:
//
//  - Every number is declared in ui/ranges.ts as a reference range, a target, or context only, and
//    is drawn differently in each case. A single "ideal range" would mis-teach about half of them.
//  - The risk indices the engine has always computed are on the screen. They used to be calculated
//    every frame and read by nothing.
//  - Channels a real anaesthesia monitor carries, and this model does not compute, are drawn in
//    their slot and marked "not modelled". Nothing is synthesised. A drawn capnogram that no gas
//    model produced would destroy the only property that makes this tool defensible.

import { Waveform } from './Waveform';
import type { Frame } from '../engine/simulate';
import { bsa } from '../engine/simulate';
import { clockText } from './kit';
import { setDisplay } from './display';
import { useDisplay } from './useDisplay';
import { PARAMETERS, positionInRange, type ParameterSpec } from './ranges';
import { CHANNEL_NOISE, reading } from '../engine/noise';
import { useRealism } from './realism';

export interface MonitorTargets {
  map?: number;
  cardiacIndex?: number;
  svo2?: number;
  rationale?: string;
}

type Level = '' | 'caution' | 'alarm';

/** Out-of-range states carry a symbol as well as a colour: colour alone is not a safe signal. */
function cue(level: Level, low: boolean): string {
  if (!level) return '';
  return low ? '▼' : '▲';
}

/**
 * Where a value sits against its alarm limits, and a note of it for the announcement.
 *
 * The collector is filled while the monitor renders, by the same calls that colour the numbers, so
 * what a screen reader is told and what a sighted user sees can never drift apart. `collect` is
 * reset at the top of each render of the monitor and read at the bottom of the same render.
 */
let collected: string[] = [];

function band(
  label: string,
  v: number,
  cautionLow: number,
  alarmLow: number,
  cautionHigh: number,
  alarmHigh: number,
) {
  const out = (level: Level, low: boolean) => {
    if (level) collected.push(`${label} ${low ? 'low' : 'high'}${level === 'caution' ? ' (caution)' : ''}`);
    return { level, low };
  };
  if (v <= alarmLow) return out('alarm' as Level, true);
  if (v >= alarmHigh) return out('alarm' as Level, false);
  if (v <= cautionLow) return out('caution' as Level, true);
  if (v >= cautionHigh) return out('caution' as Level, false);
  return out('' as Level, false);
}

function RangeBar(props: { spec: ParameterSpec; value: number; target?: number }) {
  if (props.spec.kind === 'context') {
    return <div class="range-bar context" title="No target exists for this number. Read its direction, not its value." />;
  }
  const pos = positionInRange(props.spec, props.value);
  if (props.spec.kind === 'target') {
    if (props.target === undefined) return <div class="range-bar context" />;
    // The target bar is drawn around the case's own target, half of it either side.
    const span = Math.max(10, props.target * 0.5);
    const p = Math.max(0, Math.min(1, (props.value - (props.target - span)) / (2 * span)));
    const t = 0.5;
    return (
      <div class="range-bar target" title={`Target ${props.target} ${props.spec.unit}`}>
        <span class="marker" style={`left:${(p * 100).toFixed(1)}%`} />
        <span class="target-tick" style={`left:${(t * 100).toFixed(1)}%`} />
      </div>
    );
  }
  if (pos === null) return <div class="range-bar context" />;
  return (
    <div class="range-bar reference" title={`Reference ${props.spec.low}–${props.spec.high} ${props.spec.unit}`}>
      <span class="band" />
      <span class="marker" style={`left:${(pos * 100).toFixed(1)}%`} />
    </div>
  );
}

function Vital(props: {
  spec: ParameterSpec;
  value: number;
  text: string;
  level?: Level;
  low?: boolean;
  target?: number;
  onExplain?: (spec: ParameterSpec) => void;
}) {
  const level = props.level ?? '';
  const mark = cue(level, props.low ?? false);
  const kind = props.spec.kind;
  return (
    <button
      type="button"
      class={`vital ${level} ${kind}`}
      onClick={() => props.onExplain?.(props.spec)}
      aria-label={`${props.spec.label} ${props.text} ${props.spec.unit}. ${kind === 'context' ? 'No target; context only.' : ''} Tap for what this number is.`}
    >
      <span class="label">
        {props.spec.label}
        {props.spec.unit && <span class="unit">{props.spec.unit}</span>}
      </span>
      <span class="value">
        {props.text}
        {mark && <span class="cue">{mark}</span>}
      </span>
      <RangeBar spec={props.spec} value={props.value} target={props.target} />
    </button>
  );
}

/** A channel a real monitor carries that this model does not compute. Drawn, never synthesised. */
function NotModelled(props: { label: string; note: string }) {
  return (
    <div class="vital not-modelled" title={props.note}>
      <span class="label">{props.label}</span>
      <span class="value">—</span>
      <span class="nm">not modelled</span>
    </div>
  );
}

/**
 * What a screen reader is told. It is a sentence, not a stream: the text only changes when the set
 * of alarms or the patient's events changes, so the reader announces a crossing rather than
 * reading the monitor out every frame.
 */
function Announcement(props: { frame: Frame }) {
  const events = props.frame.state.events;
  const alarms = collected.length ? collected.join(', ') : 'all values within their limits';
  const last = events.length ? ` Latest event: ${events[events.length - 1].text}.` : '';
  const rhythm = props.frame.state.rhythm === 'sinus' ? '' : ` Rhythm: ${props.frame.state.rhythm}.`;
  return (
    <p class="sr-only" role="status" aria-live="polite">
      {alarms}.{rhythm}
      {last}
    </p>
  );
}

/**
 * The same haemodynamics as the instruments would report them. Only the channels with a figure in
 * CHANNEL_NOISE are touched; a derived number such as the coupling ratio is left as the model has
 * it, because adding noise to it twice would overstate it.
 */
function noisyHaemodynamics(h: Frame['haemo'], t: number, seed: number): Frame['haemo'] {
  const out = { ...h };
  for (const channel of Object.keys(CHANNEL_NOISE) as Array<keyof typeof out>) {
    const value = out[channel];
    if (typeof value !== 'number') continue;
    (out[channel] as number) = reading(channel as string, value, t, seed);
  }
  return out;
}

export function Monitor(props: {
  frame: Frame;
  weightKg: number;
  targets?: MonitorTargets;
  showDetail?: boolean;
  static?: boolean;
  onExplain?: (spec: ParameterSpec) => void;
}) {
  const trueHaemo = props.frame.haemo;
  const realism = useRealism();
  const display = useDisplay();
  const detail = props.showDetail ?? display.density === 'full';
  const trace = display.trace && !props.static;
  // Measurement noise lives here, at the instrument, and nowhere else. `trueHaemo` is the
  // circulation; `h` is what the monitor claims about it. Everything below, the alarms included,
  // reads the claim, because that is what a bedside decision is actually made on.
  const h = realism.measurementNoise ? noisyHaemodynamics(trueHaemo, props.frame.state.t, realism.seed) : trueHaemo;
  const ci = h.cardiacOutput / bsa(props.weightKg);
  const P = PARAMETERS;
  const explain = props.onExplain;
  collected = [];

  return (
    <div class="monitor">
      <div class="monitor-grid">
        <Vital spec={P.heartRate} value={h.heartRate} text={h.heartRate.toFixed(0)} {...band('Heart rate', h.heartRate, 50, 40, 120, 150)} onExplain={explain} />
        <Vital
          spec={{ ...P.map, label: 'ABP', unit: 'mmHg' }}
          value={h.systolic}
          text={`${h.systolic.toFixed(0)}/${h.diastolic.toFixed(0)}`}
          {...band('Systolic pressure', h.systolic, 90, 75, 180, 210)}
          target={props.targets?.map}
          onExplain={explain}
        />
        <Vital
          spec={P.map}
          value={h.map}
          text={h.map.toFixed(0)}
          {...band('MAP', h.map, props.targets?.map ?? 65, (props.targets?.map ?? 65) - 10, 110, 130)}
          target={props.targets?.map}
          onExplain={explain}
        />
        <Vital spec={P.cardiacOutput} value={h.cardiacOutput} text={h.cardiacOutput.toFixed(1)} {...band('Cardiac output', h.cardiacOutput, 3.5, 2.5, 9, 12)} onExplain={explain} />
        <Vital spec={P.cardiacIndex} value={ci} text={ci.toFixed(1)} {...band('Cardiac index', ci, 2.2, 1.8, 4.5, 6)} target={props.targets?.cardiacIndex} onExplain={explain} />
        <Vital spec={P.strokeVolume} value={h.strokeVolume} text={h.strokeVolume.toFixed(0)} {...band('Stroke volume', h.strokeVolume, 45, 30, 140, 170)} onExplain={explain} />
        <Vital spec={P.svr} value={h.svr} text={h.svr.toFixed(0)} {...band('SVR', h.svr, 700, 500, 1600, 2200)} onExplain={explain} />
        <Vital spec={P.cvp} value={h.cvp} text={h.cvp.toFixed(0)} {...band('CVP', h.cvp, -99, -99, 12, 18)} onExplain={explain} />
        <Vital spec={P.sao2} value={h.sao2 * 100} text={(h.sao2 * 100).toFixed(0)} {...band('Arterial saturation', h.sao2 * 100, 94, 90, 999, 999)} onExplain={explain} />
        <Vital spec={P.lactate} value={h.lactate} text={h.lactate.toFixed(1)} {...band('Lactate', h.lactate, -99, -99, 2, 4)} onExplain={explain} />
        {detail && (
          <>
            <Vital spec={P.wedge} value={h.wedge} text={h.wedge.toFixed(0)} {...band('Wedge pressure', h.wedge, -99, -99, 18, 25)} onExplain={explain} />
            <Vital spec={P.pvr} value={h.pvr} text={h.pvr.toFixed(0)} {...band('PVR', h.pvr, -99, -99, 250, 400)} onExplain={explain} />
            <Vital
              spec={P.svo2}
              value={h.svo2 * 100}
              text={(h.svo2 * 100).toFixed(0)}
              {...band('Mixed venous saturation', h.svo2 * 100, 60, 50, 999, 999)}
              target={props.targets?.svo2}
              onExplain={explain}
            />
            <Vital spec={P.coupling} value={h.coupling} text={h.coupling.toFixed(2)} onExplain={explain} />
            <NotModelled label="EtCO₂" note="Ventilation and gas exchange are not modelled in this version. A capnogram drawn without a gas model would be a picture, not a measurement." />
            <NotModelled label="Temp" note="Thermal physiology is not modelled in this version." />
          </>
        )}
      </div>

      {trace && <Waveform haemo={h} arterialTone={props.frame.effective.arterialTone} t={props.frame.state.t} />}

      <Announcement frame={props.frame} />

      <div class="risk-row">
        <Risk
          label="Arrhythmia"
          value={props.frame.arrhythmiaRisk}
          note="Rises with β₁ drive and with heart rate. Held high for long enough, it stops being a risk: the rhythm changes and the filling pays for it."
        />
        {props.frame.state.rhythm !== 'sinus' && (
          <span
            class="risk flag"
            title={
              props.frame.state.rhythm === 'fibrillation'
                ? 'Atrial contraction has been lost. Both ventricles fill less at the same filling pressure, and it does not come back when the drive is reduced.'
                : 'Frequent ventricular ectopy. Nothing is being lost yet; this is the warning.'
            }
          >
            {props.frame.state.rhythm === 'fibrillation' ? 'Atrial fibrillation' : 'Ventricular ectopy'}
          </span>
        )}
        <Risk label="Digital/mesenteric" value={props.frame.ischaemiaRisk} note="Cumulative α₁ and V₁ₐ exposure. This is where the cost of a vasoconstrictor shows up that the blood pressure never does." />
        {props.frame.pulmonaryOedema && (
          <span class="risk flag" title={`Extravascular lung water ${props.frame.lungWater.toFixed(0)} mL, shunting ${(h.shunt * 100).toFixed(0)}% of pulmonary blood flow past flooded alveoli`}>
            Pulmonary oedema · shunt {(h.shunt * 100).toFixed(0)}%
          </span>
        )}
        {props.frame.oxygenDebt && <span class="risk flag" title="Oxygen consumption has become supply-dependent">Oxygen debt</span>}
        {props.frame.state.gutIschaemia > 0 && (
          <span
            class="risk flag"
            title="The gut has been ischaemic and is producing lactate of its own. From here the lactate is no longer telling you about oxygen delivery alone, and it does not come back down when the infusion does."
          >
            Mesenteric ischaemia
          </span>
        )}
        {props.frame.haemo.tricuspidRegurgitation > 0.02 && (
          <span
            class="risk flag"
            title="The right ventricle has dilated far enough to stretch its own annulus. Part of each beat is going backwards into the right atrium instead of into the lungs, which is why the central venous pressure is rising while the output falls."
          >
            Tricuspid regurgitation {(props.frame.haemo.tricuspidRegurgitation * 100).toFixed(0)}%
          </span>
        )}
      </div>

      <div class="sweep">
        <div class="sweep-controls">
          <button
            type="button"
            class={`btn tiny ${display.trace ? 'on' : ''}`}
            aria-pressed={display.trace}
            onClick={() => setDisplay({ trace: !display.trace })}
            title="Show or hide the rolling arterial pressure trace. The numbers are unaffected either way."
          >
            {display.trace ? 'Hide art line' : 'Show art line'}
          </button>
          <button
            type="button"
            class={`btn tiny ${display.density === 'full' ? 'on' : ''}`}
            aria-pressed={display.density === 'full'}
            onClick={() => setDisplay({ density: display.density === 'full' ? 'focused' : 'full' })}
          >
            {display.density === 'full' ? 'Full display' : 'Focused display'}
          </button>
        </div>
        {realism.measurementNoise && (
          <span class="sweep-label" title="Readings carry seeded measurement noise. The circulation underneath is unchanged; turn it off in Settings.">
            noise · seed {realism.seed}
          </span>
        )}
        <span class="sweep-label">{trace ? 'ABP · 6 s' : 'Trace hidden'}</span>
        <span>{clockText(props.frame.state.t)}</span>
      </div>
    </div>
  );
}

function Risk(props: { label: string; value: number; note: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, props.value)) * 100);
  const level = pct >= 60 ? 'alarm' : pct >= 30 ? 'caution' : '';
  return (
    <span class={`risk ${level}`} title={props.note}>
      {props.label}
      <span class="risk-meter" aria-hidden="true">
        <span style={`width:${pct}%`} />
      </span>
      <span class="risk-value">{pct}%</span>
    </span>
  );
}
