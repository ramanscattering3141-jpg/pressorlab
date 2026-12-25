// The physiology primer: read this, then go and break something in the simulator.
//
// The order is deliberate. Receptors, then the variables on the monitor, then the equations that
// connect them, then the shock patterns, then the live loops. Cognitive load theory's advice for
// this kind of material is to segment it and to signal what matters rather than present everything
// at once (van Merriënboer & Sweller 2010; Young et al. 2014), so each table is collapsible and
// only the first is open when the page loads.

import { useState } from 'preact/hooks';
import { href, navigate } from '../router';
import { useSim } from '../store';
import { DRUGS } from '../engine/pharmacology';
import { DRUG_IDS } from '../engine/types';
import { scenarioById } from '../engine/scenarios';
import { Card, RefLink, RefList } from '../ui/kit';
import { Monitor } from '../ui/Monitor';
import { PvLoop } from '../ui/PvLoop';
import { GuytonPlot } from '../ui/GuytonPlot';
import {
  DIR_SYMBOL,
  DIR_WORD,
  EQUATION_ROWS,
  RECEPTOR_ROWS,
  SHOCK_NOT_MODELLED,
  SHOCK_PATTERNS,
  VARIABLE_ROWS,
  type Dir,
} from '../content/physiology';

function Section(props: { id: string; title: string; lead: string; open?: boolean; children: preact.ComponentChildren }) {
  const [open, setOpen] = useState(props.open ?? false);
  return (
    <section class="primer-section" id={props.id}>
      <button type="button" class="primer-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          <strong>{props.title}</strong>
          <small>{props.lead}</small>
        </span>
        {/* The chevron sits at the far end rather than in front of the title, so the title starts
            on the same left edge as the body it opens. */}
        <span class="primer-chevron" aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && <div class="primer-body">{props.children}</div>}
    </section>
  );
}

function Arrow(props: { dir?: Dir }) {
  if (!props.dir) return <span class="dir none" title="not a defining feature of this pattern">·</span>;
  return (
    <span class={`dir ${props.dir}`} title={DIR_WORD[props.dir]}>
      {DIR_SYMBOL[props.dir]} <span class="dir-word">{DIR_WORD[props.dir]}</span>
    </span>
  );
}

/** Which drugs in the engine act at a receptor, strongest first. Read from the model, not typed out. */
function drugsAt(key: string): string {
  const hits = DRUG_IDS.map((id) => ({ drug: DRUGS[id], emax: DRUGS[id].receptors[key as 'a1']?.emax ?? 0 }))
    .filter((h) => h.emax > 0)
    .sort((a, b) => b.emax - a.emax);
  if (hits.length === 0) return '—';
  return hits.map((h) => `${h.drug.name}${h.emax < 0.25 ? ' (weak)' : ''}`).join(', ');
}

export function PrimerPage() {
  const sim = useSim();

  return (
    <main class="page reading tables">
      <h1 class="visually-first">Cardiovascular physiology primer</h1>

      <Card>
        <p class="lead">
          Everything on this page is here so that the simulator makes sense rather than just moves. Work through it in
          order: what the receptors do, what the numbers on the monitor actually mean, the five equations that connect
          them, and the haemodynamic fingerprint of each kind of shock. Then open a case and try to break it.
        </p>
        <div class="row-actions">
          <a class="btn primary" href={href('/cases')}>
            Open a case
          </a>
          <a class="btn" href={href('/cases')}>
            Go to the cases
          </a>
          <a class="btn" href={href('/sandbox')}>
            Physiology laboratory
          </a>
        </div>
      </Card>

      <Section
        id="receptors"
        title="1 · The receptors, and what each one actually does"
        lead="Six targets. Everything these drugs do to a patient happens through one of them."
        open
      >
        <p>
          The drug column is generated from the simulator&rsquo;s own receptor table, so it is exactly what the engine
          uses when you titrate.
        </p>
        <div class="scroller">
          <table class="data stacks">
            <thead>
              <tr>
                <th>Receptor</th>
                <th>Transduction</th>
                <th>Second messenger</th>
                <th>Where</th>
                <th>Cardiovascular effect</th>
                <th>Drugs in this simulator</th>
              </tr>
            </thead>
            <tbody>
              {RECEPTOR_ROWS.map((r) => (
                <tr key={r.key}>
                  <th scope="row">{r.name}</th>
                  <td data-label="Transduction">{r.transduction}</td>
                  <td data-label="Second messenger">{r.secondMessenger}</td>
                  <td data-label="Where">{r.sites}</td>
                  <td data-label="Cardiovascular effect">{r.effect}</td>
                  <td data-label="Drugs in this simulator">{drugsAt(r.key)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>The thing most often got wrong</h3>
        <ul class="spaced">
          {RECEPTOR_ROWS.map((r) => (
            <li key={r.key}>
              <strong>{r.name}.</strong> {r.catch}{' '}
              {r.refs.map((id, i) => (
                <span key={id}>
                  {i > 0 && ' · '}
                  <RefLink id={id} short />
                </span>
              ))}
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="variables"
        title="2 · The numbers on the monitor"
        lead="What each one is made of, and what it cannot tell you on its own."
      >
        <div class="scroller">
          <table class="data stacks">
            <thead>
              <tr>
                <th>Variable</th>
                <th>Unit</th>
                <th>Usual adult range</th>
                <th>What sets it</th>
                <th>What it does not tell you</th>
              </tr>
            </thead>
            <tbody>
              {VARIABLE_ROWS.map((v) => (
                <tr key={v.symbol}>
                  <th scope="row">
                    {v.symbol}
                    <small>{v.name}</small>
                  </th>
                  <td data-label="Unit">{v.unit}</td>
                  <td class="num" data-label="Usual adult range">{v.usual}</td>
                  <td data-label="What sets it">{v.determinants}</td>
                  <td data-label="What it does not tell you">{v.blindSpot}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p class="note">
          Ranges are the conventional adult values used for the monitor&rsquo;s colour bands. They are teaching ranges,
          not thresholds for treating anyone. <RefLink id="cecconi2014" short />
        </p>
      </Section>

      <Section
        id="equations"
        title="3 · Six equations, and what each one warns you about"
        lead="These are the equations the engine solves. Nothing in the simulator contradicts them."
      >
        <div class="scroller">
          <table class="data equations stacks">
            <thead>
              <tr>
                <th>Relation</th>
                <th>Read it as</th>
                <th>What it should stop you doing</th>
              </tr>
            </thead>
            <tbody>
              {EQUATION_ROWS.map((e) => (
                <tr key={e.formula}>
                  <th scope="row">
                    <code>{e.formula}</code>
                  </th>
                  <td data-label="Read it as">{e.reads}</td>
                  <td data-label="What it should stop you doing">{e.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <RefList ids={['guyton1955', 'magder2016', 'suga1974', 'sunagawa1983', 'burkhoff2005']} title="Where these come from" />
      </Section>

      <Section
        id="patterns"
        title="4 · The four patterns, and the mixed one"
        lead="The haemodynamic fingerprint of each kind of shock, with the patient behind it one click away."
      >
        <p>
          Each arrow below was produced by running the simulator on that case and comparing it with a healthy adult. A
          test fails the build if any arrow disagrees with the model, so this table cannot drift away from the
          simulator.
        </p>
        <div class="scroller">
          <table class="data patterns">
            <thead>
              <tr>
                <th>Pattern</th>
                <th>CO</th>
                <th>SVR</th>
                <th>CVP</th>
                <th>PAOP</th>
                <th>SvO₂</th>
                <th>Lactate</th>
                <th>Typical causes</th>
              </tr>
            </thead>
            <tbody>
              {SHOCK_PATTERNS.map((p) => (
                <tr key={p.scenarioId}>
                  <th scope="row">{p.label}</th>
                  <td>
                    <Arrow dir={p.claims.cardiacOutput} />
                  </td>
                  <td>
                    <Arrow dir={p.claims.svr} />
                  </td>
                  <td>
                    <Arrow dir={p.claims.cvp} />
                  </td>
                  <td>
                    <Arrow dir={p.claims.wedge} />
                  </td>
                  <td>
                    <Arrow dir={p.claims.svo2} />
                  </td>
                  <td>
                    <Arrow dir={p.claims.lactate} />
                  </td>
                  <td>{p.causes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {SHOCK_PATTERNS.map((p) => {
          const scenario = scenarioById.get(p.scenarioId);
          return (
            <div class="pattern-detail" key={p.scenarioId}>
              <h3>{p.label}</h3>
              <p>
                <strong>Mechanism.</strong> {p.mechanism}
              </p>
              <p>
                <strong>Where you start.</strong> {p.firstMove}
              </p>
              <p>
                <strong>The trap.</strong> {p.trap}
              </p>
              {p.reading && (
                <p class="note">
                  <strong>Reading this patient.</strong> {p.reading}
                </p>
              )}
              <div class="row-actions">
                {scenario && (
                  <button
                    type="button"
                    class="btn primary"
                    onClick={() => {
                      sim.loadScenario(scenario.id, scenario.params, scenario.title);
                      navigate('/cases?case=' + scenario.id);
                    }}
                  >
                    Load this patient and titrate
                  </button>
                )}
                <a class="btn" href={href('/cases', { case: p.scenarioId })}>
                  Read the full case
                </a>
              </div>
              <RefList ids={p.refs} />
            </div>
          );
        })}

        <h3>What this simulator does not model</h3>
        <ul class="spaced">
          {SHOCK_NOT_MODELLED.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </Section>

      <Section
        id="loops"
        title="5 · The same physiology, drawn live"
        lead="Two plots of the patient running right now. Change something and watch which curve moves."
      >
        <Monitor frame={sim.frame} weightKg={sim.patient.weightKg} />
        <div class="two-up">
          <Card title="Pressure–volume loop, left ventricle">
            <PvLoop frame={sim.frame} />
            <p class="note">
              The steep line is the end-systolic pressure–volume relation; its slope is contractility. The dashed line
              is the effective arterial elastance, the load. The loop sits where they meet.{' '}
              <RefLink id="burkhoff2005" short />
            </p>
          </Card>
          <Card title="Venous return and cardiac function">
            <GuytonPlot haemo={sim.frame.haemo} />
            <p class="note">
              Cardiac output is not set by the heart alone. It sits where the heart&rsquo;s function curve crosses the
              curve describing what the circulation will return to it. <RefLink id="guyton1955" short />{' '}
              <RefLink id="magder2016" short />
            </p>
          </Card>
        </div>
        <div class="row-actions">
          <a class="btn primary" href={href('/cases')}>
            Now go and titrate something
          </a>
        </div>
      </Section>
    </main>
  );
}
