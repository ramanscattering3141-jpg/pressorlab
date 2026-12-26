// The case page: one page, three stages. Admission, manage, debrief.
//
// Version 1 opened by asking the learner to prescribe, with the patient on a different tab and
// "adjust the patient's own physiology" sitting above the drugs. The patient comes first here, the
// clock does not start until the learner says so, and the physiology laboratory is a drawer over
// the simulator rather than a separate page — because you cannot learn anything from a slider you
// cannot watch the monitor respond to.
//
// Designed at 375 pt and widened from there. On a phone the monitor is pinned and everything else
// scrolls beneath it.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { Monitor } from '../ui/Monitor';
import { Transport } from '../ui/Transport';
import { DrugPanel } from '../ui/DrugPanel';
import { Actions } from '../ui/Actions';
import { KnowledgeBase } from '../ui/KnowledgeBase';
import { MechanismPanel } from '../ui/MechanismPanel';
import { PhysioPanel } from '../ui/PhysioPanel';
import { TrendChart } from '../ui/TrendChart';
import { Predict } from '../ui/Predict';
import { institutionalCeiling } from '../ui/ceilings';
import { doseLine, getDoseUnits, useDoseUnits } from '../ui/units';
import { Card, clockText, RefList } from '../ui/kit';
import type { ParameterSpec } from '../ui/ranges';
import { SCENARIOS, scenarioById, type Scenario } from '../engine/scenarios';
import { receptorActivityByDrug, settle } from '../engine/simulate';
import { DRUGS, norepinephrineEquivalent, rateToDose } from '../engine/pharmacology';
import { DRUG_IDS, type DrugId, type SimEvent } from '../engine/types';
import { href } from '../router';
import { PROVENANCE } from '../content/provenance';
import { varyPatient } from '../engine/noise';
import { getRealism } from '../ui/realism';

/** So that one seed gives a different patient per case rather than the same perturbation. */
function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % 10000;
}
import { useSim, type AlarmEpisode } from '../store';

type Stage = 'admission' | 'manage' | 'debrief';

export function CasePage(props: { query: URLSearchParams }) {
  const sim = useSim();
  const id = props.query.get('case');
  const scenario = id ? scenarioById.get(id) : undefined;
  const [stage, setStage] = useState<Stage>('admission');
  const [drawer, setDrawer] = useState<'none' | 'physiology' | 'reference'>('none');
  const [reference, setReference] = useState<DrugId | null>(null);
  const [explaining, setExplaining] = useState<ParameterSpec | null>(null);

  // Changing stage replaces the whole page, so start at the top of the new one. Without this,
  // "Start the clock" sits near the foot of a long admission page and the manage stage opens
  // half way down itself, below the monitor the learner is meant to be reading.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [stage]);

  // A case that is already running (resumed from storage, or returned to) opens where it was.
  useEffect(() => {
    if (scenario && sim.scenarioId === scenario.id && sim.state.t > 0) setStage('manage');
  }, [scenario?.id]);

  if (!scenario) return <CaseIndex />;

  // Every stage but the admission card reads the simulation, so every stage but the admission card
  // needs this scenario loaded into it. Only the manage tab used to do that, which meant going
  // straight from admission to the debrief reported the default healthy adult as though it were
  // the patient: on the embolism case, a mean pressure of 85 and a wedge of 11 under the heading
  // "where the patient started", when the admitted patient starts at 71 with a wedge of 2.
  const admit = (to: Stage = 'manage') => {
    // With variation on, this is a patient with this diagnosis rather than the diagnosis itself.
    // The seed is in the settings menu, so two people can admit the same one.
    const realism = getRealism();
    const params = realism.patientVariation
      ? varyPatient(scenario.params, realism.seed + hashId(scenario.id))
      : scenario.params;
    sim.loadScenario(scenario.id, params, scenario.title);
    // The clock is for managing a patient. Opening the debrief of a case nobody has managed should
    // describe the admitted patient truthfully, not quietly start treating them.
    sim.setRunning(to === 'manage');
    setStage(to);
  };

  return (
    <main class="page case">
      <h1 class="visually-first">{scenario.title}</h1>

      <nav class="stages" aria-label="Case stages">
        {(['admission', 'manage', 'debrief'] as Stage[]).map((s, i) => (
          <button
            key={s}
            type="button"
            class={`stage-tab ${stage === s ? 'on' : ''}`}
            aria-current={stage === s ? 'step' : undefined}
            onClick={() => (s !== 'admission' && sim.scenarioId !== scenario.id ? admit(s) : setStage(s))}
          >
            <span class="stage-num">{i + 1}</span>
            {s === 'admission' ? 'Admission' : s === 'manage' ? 'Manage' : 'Debrief'}
          </button>
        ))}
      </nav>

      {/* Wrapped, not passed bare: admit() now takes a stage, and handing it straight to a click
          handler feeds it the MouseEvent instead. That silently broke "Start the clock". */}
      {stage === 'admission' && <Admission scenario={scenario} onStart={() => admit()} />}
      {stage === 'manage' && (
        <Manage
          scenario={scenario}
          drawer={drawer}
          setDrawer={setDrawer}
          reference={reference}
          setReference={setReference}
          explaining={explaining}
          setExplaining={setExplaining}
          onDebrief={() => {
            sim.setRunning(false);
            setStage('debrief');
          }}
        />
      )}
      {stage === 'debrief' && <Debrief scenario={scenario} onAgain={() => { admit(); }} />}
    </main>
  );
}

/* ----------------------------------------------------------------- the index */

function CaseIndex() {
  return (
    <main class="page reading">
      <h1 class="visually-first">Cases</h1>
      <p class="lead">
        Five patients. Each one opens with the chart and the first set of observations, before the clock starts and
        before anything can be prescribed. Read the patient, then decide.
      </p>
      <div class="case-list">
        {SCENARIOS.map((s) => (
          <a class="case-card" key={s.id} href={href('/cases', { case: s.id })}>
            <strong>{s.title}</strong>
            <span class="small">{s.oneLine}</span>
            <span class="tiny muted">{s.explore.map((d) => DRUGS[d].short).join(' · ')}</span>
          </a>
        ))}
      </div>
    </main>
  );
}

/* ------------------------------------------------------------- stage 1: admission */

function Admission(props: { scenario: Scenario; onStart: () => void }) {
  const { scenario } = props;
  // The first set of numbers comes out of the model, settled, with the clock stopped. Nothing in
  // the brief states a vital sign; a test enforces that.
  const settled = useMemo(() => settle(scenario.params).frame, [scenario.id]);

  return (
    <div class="admission">
      <Card title="Patient" class="stack">
        <PatientBanner scenario={scenario} />
        <ul class="tight small">
          {scenario.presentation.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </Card>

      <Card title="At the bedside">
        <ul class="tight small">
          {scenario.bedside.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      </Card>

      <Card title="First set of observations" class="span" right={<span class="tiny muted">clock stopped</span>}>
        <Monitor frame={settled} weightKg={scenario.params.weightKg} targets={scenario.targets} static showDetail />
        <p class="note">
          These are not written down anywhere. They are what the model produces when this patient&rsquo;s fifteen
          parameters are settled, which is why the brief above describes examination findings and leaves the numbers
          to the monitor.
        </p>
      </Card>

      <Card title="What you are titrating to" class="span">
        {/* The numbers are read at a glance and the reasoning is read once, so they are set as two
            different things rather than as four bullets of the same weight. */}
        <div class="targets-body">
        <div class="case-targets">
          {scenario.targets.map !== undefined && (
            <div class="case-target">
              <span class="case-target-label">MAP</span>
              <span class="case-target-value">{scenario.targets.map}</span>
              <span class="case-target-unit">mmHg</span>
            </div>
          )}
          {scenario.targets.cardiacIndex !== undefined && (
            <div class="case-target">
              <span class="case-target-label">Cardiac index</span>
              <span class="case-target-value">{scenario.targets.cardiacIndex}</span>
              <span class="case-target-unit">L/min/m²</span>
            </div>
          )}
          {scenario.targets.svo2 !== undefined && (
            <div class="case-target">
              <span class="case-target-label">Mixed venous saturation</span>
              <span class="case-target-value">{scenario.targets.svo2}</span>
              <span class="case-target-unit">%</span>
            </div>
          )}
        </div>
        <p class="small">{scenario.targets.rationale}</p>
        </div>
      </Card>

      <Card title="Before you prescribe" class="span">
        <p class="small">
          <strong>The question this case asks:</strong> {asQuestion(scenario.problem)}
        </p>
        <p class="small muted">Worth trying, once the clock is running:</p>
        <ul class="tight small">
          {scenario.experiments.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
        <KnowledgeBase
          drugs={scenario.explore}
          lvContractility={scenario.params.lvContractility}
          arterialTone={scenario.params.arterialTone}
          weightKg={scenario.params.weightKg}
        />
      </Card>

      <div class="admission-start">
        <button type="button" class="btn primary big" onClick={props.onStart}>
          Start the clock
        </button>
        <p class="tiny muted">
          Nothing can be prescribed until the clock is running, and nothing happens to this patient until you do
          something.
        </p>
      </div>
    </div>
  );
}

/** The scenario's `problem` field restated as something the learner has to answer. */
function asQuestion(problem: string): string {
  return `${problem} What does that mean for which drug you reach for, and what will tell you that you were right?`;
}

function PatientBanner(props: { scenario: Scenario }) {
  const p = props.scenario.params;
  return (
    <div class="patient-banner">
      <strong>{props.scenario.title}</strong>
      <span>{p.weightKg} kg</span>
      <span>{props.scenario.oneLine}</span>
    </div>
  );
}

/* --------------------------------------------------------------- stage 2: manage */

function Manage(props: {
  scenario: Scenario;
  drawer: 'none' | 'physiology' | 'reference';
  setDrawer: (d: 'none' | 'physiology' | 'reference') => void;
  reference: DrugId | null;
  setReference: (d: DrugId | null) => void;
  explaining: ParameterSpec | null;
  setExplaining: (s: ParameterSpec | null) => void;
  onDebrief: () => void;
}) {
  const sim = useSim();
  const { scenario } = props;
  const perDrug = receptorActivityByDrug(sim.state);
  const [showPredict, setShowPredict] = useState(false);

  const doses = {} as Record<DrugId, number>;
  for (const id of DRUG_IDS) {
    doses[id] = sim.pumps[id].on
      ? rateToDose(DRUGS[id], sim.pumps[id].rateMlPerHour, sim.pumps[id].perMl, sim.patient.weightKg)
      : 0;
  }
  const nee = norepinephrineEquivalent(doses, sim.patient.weightKg);

  const baselineValues = {
    map: sim.baseline.haemo.map,
    hr: sim.baseline.haemo.heartRate,
    co: sim.baseline.haemo.cardiacOutput,
    svr: sim.baseline.haemo.svr,
    sv: sim.baseline.haemo.strokeVolume,
    cvp: sim.baseline.haemo.cvp,
    wedge: sim.baseline.haemo.wedge,
    lactate: sim.baseline.haemo.lactate,
    svo2: sim.baseline.haemo.svo2 * 100,
  };

  return (
    <div class="manage">
      <div class="pinned">
        <PatientBanner scenario={scenario} />
        <Monitor
          frame={sim.frame}
          weightKg={sim.patient.weightKg}
          targets={scenario.targets}
          alsoShow={scenario.teaches}
          onExplain={(s) => props.setExplaining(s)}
        />
        <Transport />
      </div>

      {props.explaining && (
        <div class="explain-strip" role="status">
          <strong>{props.explaining.label}</strong> — {props.explaining.why}
          {props.explaining.derivation && <code> {props.explaining.derivation}</code>}
          <button type="button" class="btn tiny" onClick={() => props.setExplaining(null)}>
            Close
          </button>
        </div>
      )}

      <div class="manage-body">
        <Card
          title="Infusions"
          right={
            nee > 0 ? (
              <span class="tiny muted" title="Noradrenaline-equivalent dose: a convention for describing total vasopressor burden, using the factors of Goradia et al. 2021. It is displayed, not simulated — see the model page.">
                NE-equivalent {nee.toFixed(2)} mcg/kg/min
              </span>
            ) : undefined
          }
        >
          <div class="stack" style="gap:8px">
            {scenario.explore.map((id) => (
              <DrugPanel
                key={id}
                id={id}
                perDrug={perDrug}
                compact
                onReference={() => {
                  props.setReference(id);
                  props.setDrawer('reference');
                }}
              />
            ))}
          </div>
          <details class="other-drugs">
            <summary>Other drugs, not what this case is about</summary>
            <div class="stack" style="gap:8px">
              {DRUG_IDS.filter((id) => !scenario.explore.includes(id)).map((id) => (
                <DrugPanel id={id} perDrug={perDrug} key={id} />
              ))}
            </div>
          </details>
          {DRUG_IDS.some((id) => !institutionalCeiling(id)) && (
            // Said once for the whole list. Every pump used to carry this sentence, which put the
            // same twelve words on the screen five times and buried the part that differs: the range.
            <p class="tiny muted" style="margin:10px 0 0">
              Where a pump says <em>educational range</em>, no institutional maximum has been entered for that drug
              yet, so the wider teaching range is in force. See About for why.
            </p>
          )}
        </Card>

        <Card
          title="Fluid, blood and diuretic"
          right={<span class="tiny muted">given over time, like everything else</span>}
        >
          <Actions />
        </Card>

        <Card title="Mechanism" right={<span class="tiny muted">read when something surprises you</span>}>
          <MechanismPanel />
        </Card>

        <Card title="Trends" right={<span class="tiny muted">dashed line = this patient at admission</span>}>
          <TrendChart
            trend={sim.trend}
            baseline={baselineValues}
            markers={sim.log
              .filter((e) => e.kind === 'drug' || e.kind === 'physiology' || e.kind === 'note')
              .map((e) => ({ t: e.t, label: e.text }))}
          />
        </Card>

        <Card title="What has been done">
          {sim.log.length === 0 && <p class="tiny muted">Nothing yet.</p>}
          <LogList entries={sim.log} weightKg={sim.patient.weightKg} />
        </Card>

        <Card title="Predict before you act">
          <button type="button" class="btn tiny" onClick={() => setShowPredict(!showPredict)}>
            {showPredict ? 'Hide' : 'Open the prediction exercise'}
          </button>
          {showPredict && <Predict />}
        </Card>

        <div class="manage-actions">
          <button type="button" class="btn" onClick={() => props.setDrawer(props.drawer === 'physiology' ? 'none' : 'physiology')}>
            {props.drawer === 'physiology' ? 'Close physiology' : 'Physiology drawer'}
          </button>
          <button type="button" class="btn primary" onClick={props.onDebrief}>
            Finish and debrief
          </button>
        </div>
      </div>

      {props.drawer !== 'none' && (
        <div class="drawer" role="dialog" aria-label={props.drawer === 'physiology' ? 'Physiology laboratory' : 'Drug reference'}>
          <div class="drawer-head">
            <span class="drawer-handle" aria-hidden="true" />
            <strong>{props.drawer === 'physiology' ? 'Physiology laboratory' : `Reference — ${props.reference ? DRUGS[props.reference].name : ''}`}</strong>
            <button type="button" class="btn tiny" onClick={() => props.setDrawer('none')}>
              Close
            </button>
          </div>
          <div class="drawer-body">
            {props.drawer === 'physiology' ? (
              <>
                <p class="note">
                  The monitor above is live while you drag. That is the point of the drawer: in version 1 the
                  physiology laboratory was a separate page, so you could change a parameter and never see the
                  circulation answer.
                </p>
                <PhysioPanel />
              </>
            ) : (
              props.reference && (
                <KnowledgeBase
                  drugs={[props.reference]}
                  only={props.reference}
                  lvContractility={sim.patient.lvContractility}
                  arterialTone={sim.patient.arterialTone}
                  weightKg={sim.patient.weightKg}
                  doses={doses}
                />
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------- stage 3: debrief */

function Debrief(props: { scenario: Scenario; onAgain: () => void }) {
  const sim = useSim();
  const { scenario } = props;
  const h = sim.frame.haemo;
  const b = sim.baseline.haemo;

  const rows: Array<[string, string, string]> = [
    ['MAP', b.map.toFixed(0), h.map.toFixed(0)],
    ['Heart rate', b.heartRate.toFixed(0), h.heartRate.toFixed(0)],
    ['Cardiac output', b.cardiacOutput.toFixed(2), h.cardiacOutput.toFixed(2)],
    ['Stroke volume', b.strokeVolume.toFixed(0), h.strokeVolume.toFixed(0)],
    ['SVR', b.svr.toFixed(0), h.svr.toFixed(0)],
    ['CVP', b.cvp.toFixed(0), h.cvp.toFixed(0)],
    ['PAOP', b.wedge.toFixed(0), h.wedge.toFixed(0)],
    ['SpO₂', (b.sao2 * 100).toFixed(0), (h.sao2 * 100).toFixed(0)],
    ['SvO₂', (b.svo2 * 100).toFixed(0), (h.svo2 * 100).toFixed(0)],
    ['Lactate', b.lactate.toFixed(1), h.lactate.toFixed(1)],
  ];

  const markdown = () =>
    buildDebriefMarkdown(scenario, rows, sim.log, sim.state.t, sim.patient.weightKg, sim.state.events, sim.alarms);

  return (
    <div class="debrief">
      <Card title="What you did">
        {sim.log.length === 0 ? (
          <p class="small muted">Nothing was prescribed in this run.</p>
        ) : (
          <LogList entries={inTimeOrder(sim.log)} weightKg={sim.patient.weightKg} />
        )}
      </Card>

      {sim.alarms.length > 0 && (
        <Card
          title="Every alarm this patient set off"
          right={<span class="tiny muted">read against what you were doing at the time</span>}
        >
          <table class="data">
            <thead>
              <tr>
                <th scope="col">From</th>
                <th scope="col">For</th>
                <th scope="col">Channel</th>
                <th scope="col">Worst</th>
              </tr>
            </thead>
            <tbody>
              {sim.alarms.map((a) => (
                <tr key={a.id}>
                  <td class="mono tiny">{clockText(a.from)}</td>
                  <td class="mono tiny">{a.to === null ? 'open at the end' : clockText(a.to - a.from)}</td>
                  <td>
                    {a.label} {a.low ? 'low' : 'high'}
                    {a.priority === 'medium' && <span class="tiny muted"> (caution)</span>}
                  </td>
                  <td class="num">{a.worst.toFixed(a.worst < 10 ? 1 : 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {sim.state.events.length > 0 && (
        <Card title="What happened to the patient">
          <ul class="tight small">
            {sim.state.events.map((e) => (
              <li key={e.id}>
                <span class="mono tiny">{clockText(e.t)}</span> <strong>{e.text}</strong> — {e.consequence}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Where the patient started and where they finished">
        <table class="data">
          <thead>
            <tr>
              <th>Variable</th>
              <th class="num">At admission</th>
              <th class="num">Now</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, from, to]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td class="num">{from}</td>
                <td class="num">{to}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p class="note">
          Targets for this case: {scenario.targets.map !== undefined && `MAP ${scenario.targets.map} mmHg`}
          {scenario.targets.cardiacIndex !== undefined && `, CI ${scenario.targets.cardiacIndex} L/min/m²`}
          {scenario.targets.svo2 !== undefined && `, SvO₂ ${scenario.targets.svo2}%`}.
        </p>
      </Card>

      <Card title="The points this case exists to make">
        <ul class="spaced small">
          {scenario.debrief.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
        <RefList ids={scenario.refs} />
      </Card>

      <div class="manage-actions">
        <button
          type="button"
          class="btn"
          onClick={() => {
            const blob = new Blob([markdown()], { type: 'text/markdown' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `pressorlab-${scenario.id}-debrief.md`;
            a.click();
            URL.revokeObjectURL(url);
          }}
        >
          Export the debrief
        </button>
        <button type="button" class="btn primary" onClick={props.onAgain}>
          Run it again
        </button>
        <a class="btn" href={href('/cases')}>
          Another case
        </a>
      </div>
    </div>
  );
}


/**
 * A log line, with the dose written in whichever unit the learner has chosen and the other beside it.
 * The log stores the delivered dose; only the rendering follows the preference.
 */
function logText(e: ReturnType<typeof useSim>['log'][number], weightKg: number, pref: ReturnType<typeof useDoseUnits>): string {
  if (e.kind !== 'drug' || !e.drug || e.newDose === undefined) return e.text;
  if (e.newDose <= 0) return e.text;
  return `${e.text} to ${doseLine(DRUGS[e.drug], e.newDose, weightKg, pref)}`;
}

/**
 * The log is kept newest-first, which is what a running list at the bedside wants. A debrief is a
 * narrative and has to read forwards, so it is turned round here rather than stored twice.
 */
function inTimeOrder<T extends { t: number; id: number }>(entries: T[]): T[] {
  return [...entries].sort((a, b) => a.t - b.t || a.id - b.id);
}

function LogList(props: { entries: ReturnType<typeof useSim>['log']; weightKg: number }) {
  const pref = useDoseUnits();
  return (
    <div class="log">
      {props.entries.map((e) => (
        <div key={e.id} class="log-entry">
          <span class="mono tiny">{clockText(e.t)}</span> {logText(e, props.weightKg, pref)}
        </div>
      ))}
    </div>
  );
}

function buildDebriefMarkdown(
  scenario: Scenario,
  rows: Array<[string, string, string]>,
  log: ReturnType<typeof useSim>['log'],
  t: number,
  weightKg: number,
  events: SimEvent[],
  alarms: AlarmEpisode[],
): string {
  const pref = getDoseUnits();
  const lines: string[] = [
    `# PressorLab V2 debrief — ${scenario.title}`,
    '',
    'An educational simulation. Not a medical device, and nothing in it is clinical advice.',
    '',
    PROVENANCE.reviewer === null
      ? `PressorLab ${PROVENANCE.version} (build ${PROVENANCE.commit}). This content has not been reviewed by a clinician.`
      : `PressorLab ${PROVENANCE.version} (build ${PROVENANCE.commit}). Content reviewed by ${PROVENANCE.reviewer.name} on ${PROVENANCE.reviewedOn}.`,
    '',
    `Elapsed simulated time: ${clockText(t)}`,
    ...(getRealism().measurementNoise || getRealism().patientVariation
      ? [
          '',
          `Realism settings: ${[
            getRealism().measurementNoise ? 'measurement noise' : null,
            getRealism().patientVariation ? 'patient variation' : null,
          ]
            .filter(Boolean)
            .join(' and ')}, seed ${getRealism().seed}.`,
        ]
      : []),
    '',
    '## The patient',
    '',
    ...scenario.presentation.map((p) => `- ${p}`),
    '',
    '## What was done',
    '',
    ...(log.length
      ? inTimeOrder(log).map((e) => `- ${clockText(e.t)} — ${logText(e, weightKg, pref)}`)
      : ['- Nothing was prescribed in this run.']),
    '',
    '## Haemodynamics',
    '',
    '| Variable | At admission | At the end |',
    '| --- | ---: | ---: |',
    ...rows.map(([l, a, b]) => `| ${l} | ${a} | ${b} |`),
    '',
    ...(alarms.length
      ? [
          '## Every alarm this patient set off',
          '',
          '| From | For | Channel | Worst |',
          '| --- | --- | --- | ---: |',
          ...alarms.map(
            (a) =>
              `| ${clockText(a.from)} | ${a.to === null ? 'open at the end' : clockText(a.to - a.from)} | ${a.label} ${
                a.low ? 'low' : 'high'
              }${a.priority === 'medium' ? ' (caution)' : ''} | ${a.worst.toFixed(a.worst < 10 ? 1 : 0)} |`,
          ),
          '',
        ]
      : []),
    ...(events.length
      ? ['## What happened to the patient', '', ...events.map((e) => `- ${clockText(e.t)} — **${e.text}.** ${e.consequence}`), '']
      : []),
    '## The points this case makes',
    '',
    ...scenario.debrief.map((d) => `- ${d}`),
    '',
  ];
  return lines.join('\n');
}
