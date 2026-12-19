// The simulation store: one running patient, shared by every page.
//
// The interface never computes a haemodynamic number. It holds the patient's parameters and the
// pump settings, hands them to the engine, and displays what comes back.

import { createContext } from 'preact';
import { useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NORMAL } from './engine/config';
import { noisyHaemodynamics } from './engine/noise';
import { scenarioById } from './engine/scenarios';
import { activeAlarms } from './ui/alarms';
import { getRealism } from './ui/realism';
import { DRUGS, doseToRate, rateToDose } from './engine/pharmacology';
import { advance, evaluate, initialState, noInfusions, settle, STEP, type Frame } from './engine/simulate';
import {
  DRUG_IDS,
  type ActionKind,
  type DrugId,
  type Infusion,
  type PatientParams,
  type SimState,
  type TimedAction,
} from './engine/types';

/** What the interface asks for when something other than a pump is given. */
export interface GiveAction {
  kind: ActionKind;
  /** Fluid and blood: the volume and how long it runs for. */
  volumeMl: number;
  overMinutes: number;
  /** Diuretic: the dose. */
  doseMg?: number;
  /** How it should read in the log. */
  label: string;
}

/** What the pump is set to. The delivered dose is derived from these, never set directly. */
export interface PumpSetting {
  on: boolean;
  /** Concentration of the made-up syringe or bag, in the drug's concentration unit. */
  perMl: number;
  /** Pump rate, mL/hour. */
  rateMlPerHour: number;
}

export type Pumps = Record<DrugId, PumpSetting>;

export function defaultPumps(weightKg: number): Pumps {
  const out = {} as Pumps;
  for (const id of DRUG_IDS) {
    const drug = DRUGS[id];
    out[id] = {
      on: false,
      perMl: drug.concentrations[0].perMl,
      rateMlPerHour: doseToRate(drug, drug.doseRange.typicalStart, drug.concentrations[0].perMl, weightKg),
    };
  }
  return out;
}

export type Loading = Partial<Record<DrugId, { dose: number; untilT: number }>>;

export function pumpsToInfusions(
  pumps: Pumps,
  weightKg: number,
  loading?: Loading,
  t = 0,
): Record<DrugId, Infusion> {
  const out = noInfusions();
  for (const id of DRUG_IDS) {
    const p = pumps[id];
    let dose = p.on ? rateToDose(DRUGS[id], p.rateMlPerHour, p.perMl, weightKg) : 0;
    let on = p.on;
    const load = loading?.[id];
    if (load && t < load.untilT) {
      // A loading dose is a second infusion running into the same patient for its stated time.
      dose += load.dose;
      on = true;
    }
    out[id] = { on, dose };
  }
  return out;
}

/** The dose, in the drug's own units, that its conventional loading infusion delivers. */
export function loadingDose(id: DrugId, weightKg: number): number | null {
  const drug = DRUGS[id];
  if (!drug.loading) return null;
  const mcgPerMinute = (drug.loading.mcgPerKg * weightKg) / drug.loading.overMinutes;
  return drug.doseUnit === 'mcg/kg/min' ? mcgPerMinute / weightKg : mcgPerMinute;
}

export interface TrendPoint {
  t: number;
  map: number;
  hr: number;
  co: number;
  svr: number;
  sv: number;
  cvp: number;
  wedge: number;
  lactate: number;
  svo2: number;
}

export interface LogEntry {
  id: number;
  t: number;
  kind: 'drug' | 'physiology' | 'scenario' | 'note';
  text: string;
  drug?: DrugId;
  oldDose?: number;
  newDose?: number;
  /** Frames either side of the change, for the explanation panel. */
  before?: Frame;
  after?: Frame;
  /** Filled in once the patient has had time to respond. */
  settled?: Frame;
}

/** One episode of one channel being out of limits, from the crossing to the moment it came back. */
export interface AlarmEpisode {
  id: number;
  channel: string;
  label: string;
  priority: 'high' | 'medium';
  low: boolean;
  from: number;
  /** Null while it is still alarming. */
  to: number | null;
  /** The worst value reached during the episode. */
  worst: number;
}

export interface Prediction {
  map: 'up' | 'down' | 'same';
  hr: 'up' | 'down' | 'same';
  co: 'up' | 'down' | 'same';
  svr: 'up' | 'down' | 'same';
  sv: 'up' | 'down' | 'same';
}

export const SPEEDS = [1, 2, 5, 15, 60] as const;
export type Speed = (typeof SPEEDS)[number];

export interface Sim {
  patient: PatientParams;
  setPatient: (p: Partial<PatientParams>, note?: string) => void;
  pumps: Pumps;
  setPump: (id: DrugId, p: Partial<PumpSetting>) => void;
  state: SimState;
  frame: Frame;
  /** The frame at the moment the scenario or reset was loaded, for before/after comparison. */
  baseline: Frame;
  trend: TrendPoint[];
  log: LogEntry[];
  running: boolean;
  setRunning: (b: boolean) => void;
  speed: Speed;
  setSpeed: (s: Speed) => void;
  reset: (p?: PatientParams, label?: string) => void;
  /** Start the drug's conventional loading infusion (milrinone). */
  bolus: (id: DrugId) => void;
  /** Every alarm this patient has set off, in order, open ones included. */
  alarms: AlarmEpisode[];
  /** Fluid, blood or a diuretic, started now and running on the clock like everything else. */
  giveAction: (a: GiveAction) => void;
  /** Loading infusions still running, by drug, with the simulation time they end. */
  loading: Partial<Record<DrugId, { dose: number; untilT: number }>>;
  /** Jump forward without waiting, for the slow drugs. */
  skipMinutes: (minutes: number) => void;
  scenarioId: string | null;
  loadScenario: (id: string, p: PatientParams, title: string) => void;
  prediction: { drug: DrugId; dose: number; prediction: Prediction; before: Frame } | null;
  setPrediction: (p: Sim['prediction']) => void;
  /** Mark a note in the log. */
  note: (text: string) => void;
  /**
   * Called by a live monitor while it is on screen. The clock only advances while at least one
   * is mounted, so walking off to the evidence page does not leave a patient deteriorating behind
   * your back. Returns the function that unregisters it.
   */
  watch: () => () => void;
}

export const SimContext = createContext<Sim | null>(null);

export function useSim(): Sim {
  const s = useContext(SimContext);
  if (!s) throw new Error('useSim used outside the simulation provider');
  return s;
}

const TREND_SECONDS = 1800;

/* ------------------------------------------------------------------ persistence
 *
 * A reload used to lose everything: the patient, the infusions, the clock and the action log that
 * the debrief is built from. The session is saved to local storage a few times a minute and on the
 * way out, and restored on load. Nothing is sent anywhere — this is the browser's own storage.
 */

const SAVE_KEY = 'pressorlab-v2-session';
const SAVE_VERSION = 4;

interface SavedSession {
  version: number;
  patient: PatientParams;
  pumps: Pumps;
  state: SimState;
  scenarioId: string | null;
  log: LogEntry[];
  trend: TrendPoint[];
  /**
   * The alarm history. Added in save version 4: the debrief offers "every alarm this patient set
   * off", and before this a reload quietly emptied the table while the claim stayed.
   */
  alarms: AlarmEpisode[];
  savedAt: number;
}

function saveSession(data: Omit<SavedSession, 'version' | 'savedAt'>) {
  try {
    window.localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({ ...data, version: SAVE_VERSION, savedAt: Date.now() } satisfies SavedSession),
    );
  } catch {
    // Storage full, or turned off. The session simply will not resume.
  }
}

function loadSession(): SavedSession | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSession;
    if (parsed.version !== SAVE_VERSION) return null;
    // A state from a different engine shape would be worse than no state at all.
    if (typeof parsed.state?.t !== 'number' || !parsed.patient || !parsed.pumps) return null;
    if (typeof parsed.state.lungWater !== 'number' || typeof parsed.state.lvPerfusion !== 'number') return null;
    if (!Array.isArray(parsed.state.actions) || typeof parsed.state.volumeDeltaMl !== 'number') return null;
    if (!Array.isArray(parsed.alarms)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Nothing to do.
  }
}

/** Creates the running simulation. Called once, by the application shell. */
export function useSimulation(): Sim {
  const restored = useMemo(loadSession, []);
  const [patient, setPatientState] = useState<PatientParams>(restored?.patient ?? NORMAL);
  const [pumps, setPumps] = useState<Pumps>(() => restored?.pumps ?? defaultPumps(NORMAL.weightKg));
  const [state, setState] = useState<SimState>(() => restored?.state ?? settle(NORMAL).state);
  // A restored session comes back paused. Returning to a tab to find the clock has been running
  // without you is not a thing a simulator should do.
  const [running, setRunning] = useState(!restored);
  // How many live monitors are on screen. The run button says what the learner asked for; this
  // says whether anybody is there to see it. Both have to be true for the clock to move.
  const watchersRef = useRef(0);
  const [speed, setSpeed] = useState<Speed>(5);
  const [trend, setTrend] = useState<TrendPoint[]>(restored?.trend ?? []);
  const [log, setLog] = useState<LogEntry[]>(restored?.log ?? []);
  const [alarms, setAlarms] = useState<AlarmEpisode[]>(restored?.alarms ?? []);
  const alarmIdRef = useRef(Math.max(0, ...(restored?.alarms ?? []).map((a) => a.id)) + 1);
  const [scenarioId, setScenarioId] = useState<string | null>(restored?.scenarioId ?? null);
  const [prediction, setPrediction] = useState<Sim['prediction']>(null);
  const [baseline, setBaseline] = useState<Frame>(() => settle(NORMAL).frame);

  // Refs so the animation loop always sees current values without being restarted.
  const patientRef = useRef(patient);
  const pumpsRef = useRef(pumps);
  const stateRef = useRef(state);
  const runningRef = useRef(running);
  const speedRef = useRef<Speed>(speed);
  const [loading, setLoading] = useState<Loading>({});
  const loadingRef = useRef<Loading>(loading);
  const logIdRef = useRef((restored?.log?.[0]?.id ?? 0) + 1);
  const actionIdRef = useRef((restored?.state?.actions?.[0]?.id ?? 0) + 1);
  const eventsSeenRef = useRef(restored?.state?.events?.length ?? 0);
  const scenarioRef = useRef(scenarioId);
  const logRef = useRef(log);
  const trendRef = useRef(trend);
  const alarmsRef = useRef(alarms);
  scenarioRef.current = scenarioId;
  logRef.current = log;
  trendRef.current = trend;
  alarmsRef.current = alarms;
  loadingRef.current = loading;
  patientRef.current = patient;
  pumpsRef.current = pumps;
  stateRef.current = state;
  runningRef.current = running;
  speedRef.current = speed;

  const frame = useMemo(() => evaluate(patient, state), [patient, state]);

  // The clock. Real time is multiplied by the speed and consumed in fixed engine steps, so the
  // result does not depend on the frame rate.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let carry = 0;
    let lastSample = -Infinity;

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const realDt = Math.min(0.25, (now - last) / 1000);
      last = now;
      if (!runningRef.current || watchersRef.current === 0) {
        // Drop the time that passed while nobody was looking rather than banking it, or the
        // patient would lurch forward the moment the monitor came back.
        carry = 0;
        return;
      }
      carry += realDt * speedRef.current;
      const steps = Math.min(400, Math.floor(carry / STEP));
      if (steps <= 0) return;
      carry -= steps * STEP;
      let s = stateRef.current;
      const infusions = pumpsToInfusions(pumpsRef.current, patientRef.current.weightKg, loadingRef.current, s.t);
      for (let i = 0; i < steps; i++) {
        s = advance(patientRef.current, s, infusions, STEP);
      }
      stateRef.current = s;
      setState(s);
      // Anything the model decided has happened goes into the same log as the prescriptions, so
      // the debrief reads as one sequence of events rather than two.
      if (s.events.length > eventsSeenRef.current) {
        for (const e of s.events.slice(eventsSeenRef.current)) {
          pushLog({ t: e.t, kind: 'note', text: e.text });
        }
        eventsSeenRef.current = s.events.length;
      }
      if (s.t - lastSample >= 2) {
        lastSample = s.t;
        const f = evaluate(patientRef.current, s);
        const h = f.haemo;
        recordAlarms(s.t, h);
        setTrend((prev) => {
          const next = [
            ...prev,
            {
              t: s.t,
              map: h.map,
              hr: h.heartRate,
              co: h.cardiacOutput,
              svr: h.svr,
              sv: h.strokeVolume,
              cvp: h.cvp,
              wedge: h.wedge,
              lactate: h.lactate,
              svo2: h.svo2 * 100,
            },
          ];
          const cutoff = s.t - TREND_SECONDS;
          return next.filter((p) => p.t >= cutoff);
        });
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Save the session periodically and on the way out.
  useEffect(() => {
    const save = () =>
      saveSession({
        patient: patientRef.current,
        pumps: pumpsRef.current,
        state: stateRef.current,
        scenarioId: scenarioRef.current,
        log: logRef.current,
        trend: trendRef.current,
        alarms: alarmsRef.current,
      });
    const timer = window.setInterval(save, 15000);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', save);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', save);
      save();
    };
  }, []);

  /**
   * The alarm log. It reads the same limits the monitor colours by, and the same readings the
   * monitor shows, so an episode in the debrief is an episode the learner saw. An episode opens on
   * the crossing and closes when the value comes back inside.
   */
  const recordAlarms = (t: number, trueHaemo: Frame['haemo']) => {
    const realism = getRealism();
    const h = realism.measurementNoise ? noisyHaemodynamics(trueHaemo, t, realism.seed) : trueHaemo;
    const target = scenarioRef.current ? scenarioById.get(scenarioRef.current)?.targets?.map : undefined;
    const active = activeAlarms(h, target);
    setAlarms((prev) => {
      let next = prev;
      const changed = () => {
        if (next === prev) next = [...prev];
        return next;
      };
      for (const a of active) {
        const open = next.find((e) => e.channel === a.channel && e.to === null);
        if (!open) {
          changed().push({
            id: alarmIdRef.current++,
            channel: String(a.channel),
            label: a.label,
            priority: a.priority === 'high' ? 'high' : 'medium',
            low: a.low,
            from: t,
            to: null,
            worst: a.value,
          });
        } else {
          const worse = a.low ? a.value < open.worst : a.value > open.worst;
          if (worse || (a.priority === 'high' && open.priority !== 'high')) {
            const i = changed().indexOf(open);
            next[i] = { ...open, worst: worse ? a.value : open.worst, priority: a.priority === 'high' ? 'high' : open.priority };
          }
        }
      }
      for (const e of next) {
        if (e.to === null && !active.some((a: { channel: unknown }) => String(a.channel) === e.channel)) {
          const i = changed().indexOf(e);
          next[i] = { ...e, to: t };
        }
      }
      return next;
    });
  };

  const pushLog = (entry: Omit<LogEntry, 'id'>) => {
    setLog((prev) => [{ ...entry, id: logIdRef.current++ }, ...prev].slice(0, 60));
  };

  const setPump: Sim['setPump'] = (id, patch) => {
    const before = evaluate(patientRef.current, stateRef.current);
    const current = pumpsRef.current[id];
    const next = { ...current, ...patch };
    const weight = patientRef.current.weightKg;
    const oldDose = current.on ? rateToDose(DRUGS[id], current.rateMlPerHour, current.perMl, weight) : 0;
    const newDose = next.on ? rateToDose(DRUGS[id], next.rateMlPerHour, next.perMl, weight) : 0;
    setPumps((prev) => ({ ...prev, [id]: next }));
    // A change of concentration alone, with the rate adjusted to keep the dose, is not a change of
    // treatment: the log only records a change in what is actually delivered.
    if (Math.abs(newDose - oldDose) > Math.max(1e-6, Math.abs(oldDose) * 0.005)) {
      pushLog({
        t: stateRef.current.t,
        kind: 'drug',
        drug: id,
        oldDose,
        newDose,
        text: `${DRUGS[id].name} ${newDose === 0 ? 'stopped' : oldDose === 0 ? 'started' : newDose > oldDose ? 'increased' : 'reduced'}`,
        before,
      });
    }
  };

  const setPatient: Sim['setPatient'] = (patch, label) => {
    setPatientState((prev) => ({ ...prev, ...patch }));
    if (label) pushLog({ t: stateRef.current.t, kind: 'physiology', text: label });
  };

  const reset: Sim['reset'] = (p = NORMAL, label = 'Reset to a healthy adult') => {
    const { state: s, frame: f } = settle(p);
    setPatientState(p);
    setPumps(defaultPumps(p.weightKg));
    stateRef.current = s;
    setState(s);
    setTrend([]);
    setBaseline(f);
    setLoading({});
    setScenarioId(null);
    setPrediction(null);
    setLog([{ id: logIdRef.current++, t: 0, kind: 'note', text: label }]);
    eventsSeenRef.current = 0;
    setAlarms([]);
  };

  const loadScenario: Sim['loadScenario'] = (id, p, title) => {
    const { state: s, frame: f } = settle(p);
    setPatientState(p);
    setPumps(defaultPumps(p.weightKg));
    stateRef.current = s;
    setState(s);
    setTrend([]);
    setBaseline(f);
    setLoading({});
    setScenarioId(id);
    setPrediction(null);
    setRunning(true);
    setLog([{ id: logIdRef.current++, t: 0, kind: 'scenario', text: title }]);
    eventsSeenRef.current = 0;
    setAlarms([]);
  };

  const giveAction: Sim['giveAction'] = (a) => {
    const before = evaluate(patientRef.current, stateRef.current);
    const action: TimedAction = {
      id: actionIdRef.current++,
      kind: a.kind,
      remainingMl: a.kind === 'diuretic' ? 0 : a.volumeMl,
      mlPerMin: a.kind === 'diuretic' ? 0 : a.volumeMl / Math.max(1, a.overMinutes),
      doseMg: a.doseMg ?? 0,
      givenAtT: stateRef.current.t,
    };
    stateRef.current = { ...stateRef.current, actions: [...stateRef.current.actions, action] };
    setState(stateRef.current);
    pushLog({ t: stateRef.current.t, kind: 'physiology', text: a.label, before });
  };

  const bolus: Sim['bolus'] = (id) => {
    const drug = DRUGS[id];
    const dose = loadingDose(id, patientRef.current.weightKg);
    if (!drug.loading || dose === null) return;
    setLoading((prev) => ({
      ...prev,
      [id]: { dose, untilT: stateRef.current.t + drug.loading!.overMinutes * 60 },
    }));
    pushLog({
      t: stateRef.current.t,
      kind: 'drug',
      drug: id,
      text: `${drug.name} loading infusion, ${drug.loading.mcgPerKg} mcg/kg over ${drug.loading.overMinutes} min`,
      before: evaluate(patientRef.current, stateRef.current),
    });
  };

  const skipMinutes: Sim['skipMinutes'] = (minutes) => {
    const infusions = pumpsToInfusions(
      pumpsRef.current,
      patientRef.current.weightKg,
      loadingRef.current,
      stateRef.current.t,
    );
    const s = advance(patientRef.current, stateRef.current, infusions, minutes * 60);
    stateRef.current = s;
    setState(s);
    pushLog({ t: s.t, kind: 'note', text: `Skipped forward ${minutes} minutes` });
  };

  const note: Sim['note'] = (text) => pushLog({ t: stateRef.current.t, kind: 'note', text });

  return {
    patient,
    setPatient,
    pumps,
    setPump,
    state,
    frame,
    baseline,
    trend,
    log,
    running,
    setRunning,
    watch: () => {
      watchersRef.current++;
      return () => {
        watchersRef.current = Math.max(0, watchersRef.current - 1);
      };
    },
    speed,
    setSpeed,
    reset,
    bolus,
    alarms,
    giveAction,
    loading,
    skipMinutes,
    scenarioId,
    loadScenario,
    prediction,
    setPrediction,
    note,
  };
}

export { initialState, DRUGS };
