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

import { useEffect, useState } from 'preact/hooks';
import { Waveform } from './Waveform';
import { Pleth, perfusionIndex } from './Pleth';
import type { Frame } from '../engine/simulate';
import { bsa } from '../engine/simulate';
import { clockText } from './kit';
import { setDisplay } from './display';
import { useDisplay } from './useDisplay';
import { PARAMETERS, positionInRange, type ParameterSpec } from './ranges';
import { alarmFor, CHANNEL_LABEL } from './alarms';
import type { Haemodynamics } from '../engine/types';
import { noisyHaemodynamics } from '../engine/noise';
import { useRealism } from './realism';
import { useSim } from '../store';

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
 * The limits themselves are in ui/alarms.ts, so the colours here, the screen-reader announcement
 * and the alarm log in the debrief cannot disagree about what is alarming. The collector is filled
 * while the monitor renders and read at the end of the same render.
 */
let collected: string[] = [];

function band(channel: keyof Haemodynamics, value: number, targetMap?: number) {
  const state = alarmFor(channel, value, targetMap);
  const label = CHANNEL_LABEL[channel] ?? String(channel);
  if (state.priority) {
    collected.push(`${label} ${state.low ? 'low' : 'high'}${state.priority === 'medium' ? ' (caution)' : ''}`);
  }
  return {
    level: (state.priority === 'high' ? 'alarm' : state.priority === 'medium' ? 'caution' : '') as Level,
    low: state.low,
  };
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
      /*
        WCAG 2.5.3, label in name: the accessible name has to contain the control's visible text,
        so that someone driving the monitor by voice can say "click HR" and be understood. The
        name used to read "HR 72 /min" while the tile reads "HR/min 72", and the reordering was
        enough to fail it on all eighteen tiles. Marking the unit aria-hidden does not help —
        axe still counts it as visible text, correctly, since a sighted speech user can see it.
        So the name now opens with exactly what is on the tile, arrow included, and explains
        itself afterwards.
      */
      aria-label={`${props.spec.label}${props.spec.unit ?? ''} ${props.text}${mark ?? ''}. ${props.spec.label} is ${props.text} ${props.spec.unit}. ${kind === 'context' ? 'No target; context only.' : ''} Tap for what this number is.`}
    >
      <span class="label">
        {props.spec.label}
        {props.spec.unit && (
          <span class="unit">{props.spec.unit}</span>
        )}
      </span>{' '}
      <span class="value">
        {props.text}
        {mark && (
          <span class="cue">{mark}</span>
        )}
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
function Announcement(props: { frame: Frame; silenced: boolean }) {
  const events = props.frame.state.events;
  const alarms = collected.length ? collected.join(', ') : 'all values within their limits';
  const last = events.length ? ` Latest event: ${events[events.length - 1].text}.` : '';
  const rhythm = props.frame.state.rhythm === 'sinus' ? '' : ` Rhythm: ${props.frame.state.rhythm}.`;
  return (
    <p class="sr-only" role="status" aria-live={props.silenced ? 'off' : 'polite'}>
      {alarms}.{rhythm}
      {last}
    </p>
  );
}

export function Monitor(props: {
  frame: Frame;
  weightKg: number;
  targets?: MonitorTargets;
  showDetail?: boolean;
  /** Channels to show even in the focused display, because the open case teaches them. */
  alsoShow?: readonly string[];
  static?: boolean;
  onExplain?: (spec: ParameterSpec) => void;
}) {
  const trueHaemo = props.frame.haemo;
  const realism = useRealism();
  // A live monitor is what licenses the clock to run. The admission preview is a still of a
  // settled patient, so it does not count.
  const { watch } = useSim();
  const isStatic = props.static ?? false;
  useEffect(() => (isStatic ? undefined : watch()), [isStatic]);
  const [silenceUntil, setSilenceUntil] = useState(0);
  const display = useDisplay();
  const detail = props.showDetail ?? display.density === 'full';
  // A case that teaches a channel gets that channel, whatever the density. Everything else the
  // focused display leaves out stays out, so the reader's own setting still decides the rest.
  const shows = (key: string) => detail || props.alsoShow?.includes(key) === true;
  const trace = display.trace && !props.static;
  // Measurement noise lives here, at the instrument, and nowhere else. `trueHaemo` is the
  // circulation; `h` is what the monitor claims about it. Everything below, the alarms included,
  // reads the claim, because that is what a bedside decision is actually made on.
  const h = realism.measurementNoise ? noisyHaemodynamics(trueHaemo, props.frame.state.t, realism.seed) : trueHaemo;
  const ci = h.cardiacOutput / bsa(props.weightKg);
  // Silencing stops the colours and the announcement shouting; it does not change a limit, a
  // number or what the log records, which is the only honest thing a silence button can do.
  const silenced = silenceUntil > props.frame.state.t;
  const P = PARAMETERS;
  const explain = props.onExplain;
  collected = [];

  return (
    <div class={`monitor ${silenced ? 'silenced' : ''}`}>
      <div class="monitor-grid">
        <Vital spec={P.heartRate} value={h.heartRate} text={h.heartRate.toFixed(0)} {...band('heartRate', h.heartRate)} onExplain={explain} />
        <Vital
          spec={{ ...P.map, label: 'ABP', unit: 'mmHg' }}
          value={h.systolic}
          text={`${h.systolic.toFixed(0)}/${h.diastolic.toFixed(0)}`}
          {...band('systolic', h.systolic, props.targets?.map)}
          target={props.targets?.map}
          onExplain={explain}
        />
        <Vital
          spec={P.map}
          value={h.map}
          text={h.map.toFixed(0)}
          {...band('map', h.map, props.targets?.map)}
          target={props.targets?.map}
          onExplain={explain}
        />
        <Vital spec={P.cardiacOutput} value={h.cardiacOutput} text={h.cardiacOutput.toFixed(1)} {...band('cardiacOutput', h.cardiacOutput)} onExplain={explain} />
        <Vital spec={P.cardiacIndex} value={ci} text={ci.toFixed(1)} {...band('cardiacIndex' as keyof Haemodynamics, ci)} target={props.targets?.cardiacIndex} onExplain={explain} />
        <Vital spec={P.strokeVolume} value={h.strokeVolume} text={h.strokeVolume.toFixed(0)} {...band('strokeVolume', h.strokeVolume)} onExplain={explain} />
        <Vital spec={P.svr} value={h.svr} text={h.svr.toFixed(0)} {...band('svr', h.svr)} onExplain={explain} />
        <Vital spec={P.cvp} value={h.cvp} text={h.cvp.toFixed(0)} {...band('cvp', h.cvp)} onExplain={explain} />
        <Vital spec={P.sao2} value={h.sao2 * 100} text={(h.sao2 * 100).toFixed(0)} {...band('sao2', h.sao2 * 100)} onExplain={explain} />
        <Vital spec={P.lactate} value={h.lactate} text={h.lactate.toFixed(1)} {...band('lactate', h.lactate)} onExplain={explain} />
        {shows('wedge') && (
          <Vital spec={P.wedge} value={h.wedge} text={h.wedge.toFixed(0)} {...band('wedge', h.wedge)} onExplain={explain} />
        )}
        {shows('pvr') && (
          <Vital spec={P.pvr} value={h.pvr} text={h.pvr.toFixed(0)} {...band('pvr', h.pvr)} onExplain={explain} />
        )}
        {shows('svo2') && (
          <Vital
            spec={P.svo2}
            value={h.svo2 * 100}
            text={(h.svo2 * 100).toFixed(0)}
            {...band('svo2', h.svo2 * 100)}
            target={props.targets?.svo2}
            onExplain={explain}
          />
        )}
        {shows('coupling') && <Vital spec={P.coupling} value={h.coupling} text={h.coupling.toFixed(2)} onExplain={explain} />}
        {detail && (
          <>
            <NotModelled label="EtCO₂" note="Ventilation and gas exchange are not modelled in this version. A capnogram drawn without a gas model would be a picture, not a measurement." />
            <NotModelled label="Temp" note="Thermal physiology is not modelled in this version." />
          </>
        )}
      </div>

      {trace && (
        <>
          <Waveform haemo={h} arterialTone={props.frame.effective.arterialTone} t={props.frame.state.t} />
          <div class="pleth-row">
            <Pleth haemo={h} arterialTone={props.frame.effective.arterialTone} t={props.frame.state.t} />
            <span
              class="sweep-label"
              title="Not a measurement. The amplitude is drawn from the model's stroke volume and arterial tone, which is why it flattens under vasoconstriction even while the arterial pressure rises."
            >
              PLETH · derived · PI {(perfusionIndex(h.strokeVolume, props.frame.effective.arterialTone) * 100).toFixed(0)}%
            </span>
          </div>
        </>
      )}

      <Announcement frame={props.frame} silenced={silenced} />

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
          <button
            type="button"
            class={`btn tiny ${silenced ? 'on' : ''}`}
            aria-pressed={silenced}
            onClick={() => setSilenceUntil(silenced ? 0 : props.frame.state.t + 120)}
            title="Silence the alarm colours for two minutes of simulated time. The limits still apply, the log still records every crossing, and the numbers do not change."
          >
            {silenced ? `Silenced ${Math.ceil(silenceUntil - props.frame.state.t)} s` : 'Silence alarms'}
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
