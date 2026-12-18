// The patient monitor. It displays what the engine calculated and nothing else.

import { Waveform } from './Waveform';
import type { Frame } from '../engine/simulate';
import { clockText } from './kit';
import { setDisplay } from './display';
import { useDisplay } from './useDisplay';

type Level = '' | 'caution' | 'alarm';

/**
 * Out-of-range states are marked by a symbol as well as a colour. Around 8% of men have a
 * red-green colour vision deficiency, so colour on its own is not a safe carrier of meaning.
 */
function cue(level: Level, low: boolean): string {
  if (!level) return '';
  return low ? '▼' : '▲';
}

function Vital(props: {
  label: string;
  value: string;
  unit?: string;
  level?: Level;
  low?: boolean;
  title?: string;
}) {
  const level = props.level ?? '';
  const mark = cue(level, props.low ?? false);
  return (
    <div class={`vital ${level}`} title={props.title}>
      <div class="label">
        {props.label}
        {props.unit && <span class="unit">{props.unit}</span>}
      </div>
      <div class="value">
        {props.value}
        {mark && (
          <span class="cue" aria-label={level === 'alarm' ? 'outside the alarm range' : 'outside the usual range'}>
            {mark}
          </span>
        )}
      </div>
    </div>
  );
}

interface Banded {
  level: Level;
  low: boolean;
}

function band(v: number, cautionLow: number, alarmLow: number, cautionHigh: number, alarmHigh: number): Banded {
  if (v <= alarmLow) return { level: 'alarm', low: true };
  if (v >= alarmHigh) return { level: 'alarm', low: false };
  if (v <= cautionLow) return { level: 'caution', low: true };
  if (v >= cautionHigh) return { level: 'caution', low: false };
  return { level: '', low: false };
}

export function Monitor(props: { frame: Frame; showDetail?: boolean; static?: boolean }) {
  const h = props.frame.haemo;
  const display = useDisplay();
  const detail = props.showDetail ?? display.density === 'full';
  const trace = display.trace && !props.static;
  return (
    <div class="monitor">
      <div class="monitor-grid">
        <Vital label="HR" value={h.heartRate.toFixed(0)} unit="/min" {...band(h.heartRate, 50, 40, 120, 150)} title="Heart rate" />
        <Vital
          label="ABP"
          value={`${h.systolic.toFixed(0)}/${h.diastolic.toFixed(0)}`}
          {...band(h.systolic, 90, 75, 180, 210)}
          title="Systolic and diastolic arterial pressure"
        />
        <Vital label="MAP" value={h.map.toFixed(0)} unit="mmHg" {...band(h.map, 65, 55, 110, 130)} title="Mean arterial pressure" />
        <Vital label="CO" value={h.cardiacOutput.toFixed(1)} unit="L/min" {...band(h.cardiacOutput, 3.5, 2.5, 9, 12)} title="Cardiac output" />
        <Vital label="SV" value={h.strokeVolume.toFixed(0)} unit="mL" {...band(h.strokeVolume, 45, 30, 140, 170)} title="Stroke volume" />
        <Vital
          label="SVR"
          value={h.svr.toFixed(0)}
          unit="dyn·s·cm⁻⁵"
          {...band(h.svr, 700, 500, 1600, 2200)}
          title="Systemic vascular resistance"
        />
        <Vital label="CVP" value={h.cvp.toFixed(0)} unit="mmHg" {...band(h.cvp, -99, -99, 12, 18)} title="Central venous pressure" />
        <Vital label="Lactate" value={h.lactate.toFixed(1)} unit="mmol/L" {...band(h.lactate, -99, -99, 2, 4)} title="Arterial lactate" />
        {detail && (
          <>
            <Vital
              label="PAOP"
              value={h.wedge.toFixed(0)}
              unit="mmHg"
              {...band(h.wedge, -99, -99, 18, 25)}
              title="Pulmonary artery occlusion pressure (left-sided filling pressure)"
            />
            <Vital label="PVR" value={h.pvr.toFixed(0)} unit="dyn·s·cm⁻⁵" {...band(h.pvr, -99, -99, 250, 400)} title="Pulmonary vascular resistance" />
            <Vital
              label="SvO₂"
              value={(h.svo2 * 100).toFixed(0)}
              unit="%"
              {...band(h.svo2 * 100, 60, 50, 999, 999)}
              title="Mixed venous oxygen saturation"
            />
          </>
        )}
      </div>
      {trace && <Waveform haemo={h} arterialTone={props.frame.effective.arterialTone} t={props.frame.state.t} />}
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
            title="Focused shows eight numbers. Full adds PAOP, PVR and SvO₂."
          >
            {display.density === 'full' ? 'Full display' : 'Focused display'}
          </button>
        </div>
        <span class="sweep-label">{trace ? 'Arterial pressure · 6 s sweep' : 'Trace hidden'}</span>
        <span>{clockText(props.frame.state.t)}</span>
      </div>
    </div>
  );
}
