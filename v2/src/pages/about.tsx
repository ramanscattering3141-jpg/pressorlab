import { Card, Disclaimer, RefLink, RefList } from '../ui/kit';
import { REFS } from '../content/refs';
import { CHANGELOG, PROVENANCE } from '../content/provenance';
import { href } from '../router';

export function AboutPage() {
  const ids = Object.keys(REFS);
  return (
    <main class="page narrow">
      <h1>About PressorLab</h1>
      <Disclaimer>
        PressorLab simulates a simplified mathematical patient. Its numbers illustrate physiological
        relationships; they are not validated clinical predictions, they have not been checked against any
        patient, and they must not be used to guide treatment, choose a drug or set a dose for anyone. It is
        not a medical device and not a clinical decision-support system.
      </Disclaimer>

      <Card title="Who wrote this and who has checked it">
        {PROVENANCE.reviewer === null ? (
          <p class="small warn-text">
            <strong>This content has not been reviewed by a clinician.</strong> It cites trials and guidelines, and
            citations can imply a review that has not happened, so it is worth saying plainly: nobody has yet read
            this material against current practice and put their name to it. Until somebody has, treat every claim
            here as a starting point for checking the primary source rather than as a statement that has been
            checked for you.
          </p>
        ) : (
          <p class="small">
            Reviewed by {PROVENANCE.reviewer.name}, {PROVENANCE.reviewer.role}, on {PROVENANCE.reviewedOn}.
          </p>
        )}
        {PROVENANCE.author && (
          <p class="small">
            Written by {PROVENANCE.author.name}, {PROVENANCE.author.role}.
          </p>
        )}
        <p class="tiny muted">
          Version {PROVENANCE.version} · build {PROVENANCE.commit} of {PROVENANCE.builtOn}. The dose ranges shown
          are educational ranges; no institutional maximum has been entered, and one will only be entered from a
          named institution's own monograph or order set with the source recorded beside it.
        </p>
      </Card>

      <Card title="What has changed">
        {CHANGELOG.map((entry) => (
          <div key={entry.version} class="stack" style="gap:4px">
            <h3 class="small">
              {entry.version} <span class="tiny muted">{entry.date}</span>
            </h3>
            <ul class="tight small">
              {entry.changes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        ))}
      </Card>

      <Card title="What it is for">
        <p class="small">
          Learning why a drug does what it does. Most vasopressor teaching is a table: this drug raises the
          pressure, that one raises the output. The table is not wrong, but it hides the mechanism, and the
          mechanism is what tells you when the table will mislead you. Here a drug has receptors and nothing
          else; the pressure change is a consequence, calculated from the same circulation every time, so the
          same drug in a different patient gives a different answer — as it does at the bedside.
        </p>
        <p class="small">
          The intended order is the order of the navigation. Start with the{' '}
          <a href={href('/')}>primer</a> for the receptors, the variables and the shock patterns, move to the{' '}
          <a href={href('/cases')}>simulator</a> to titrate, then to the <a href={href('/cases')}>cases</a> for a
          patient to be wrong about. The <a href={href('/sandbox')}>physiology laboratory</a> is there whenever you
          want the circulation with the drugs out of the way.
        </p>
      </Card>

      <Card title="Why the interface looks the way it does">
        <ul class="tight small">
          <li>
            <strong>The arterial trace can be turned off.</strong> A trace that moves every frame is useful when the
            question is about waveform morphology and a distraction when the question is about mechanism. Cognitive
            load theory's coherence principle is to remove material the current task does not need, so the trace is a
            switch on the monitor rather than a fixture, and it starts off for anyone whose system asks for reduced
            motion. <RefLink id="vanmerrienboer2010" short /> <RefLink id="young2014" short />
          </li>
          <li>
            <strong>Two display densities.</strong> Focused shows eight numbers; full adds PAOP, PVR and SvO₂. The same
            display cannot suit someone meeting SVR for the first time and someone reading filling pressures against
            mixed venous saturation, which is the expertise reversal effect. <RefLink id="young2014" short />
          </li>
          <li>
            <strong>Colour is never the only signal.</strong> Around one man in twelve has a red-green colour vision
            deficiency, so every out-of-range number carries an arrow as well as a colour.
          </li>
          <li>
            <strong>Monitor colours follow bedside convention</strong> where there is one: green for heart rate, red
            for arterial pressure, yellow for saturation.
          </li>
          <li>
            <strong>The primer's tables are tested against the engine.</strong> Every arrow in the shock-pattern table
            is produced by running the simulator on that case; a test fails the build if the model and the table
            disagree. The same rule the mechanism panel follows.
          </li>
        </ul>
      </Card>

      <Card title="How to read the numbers">
        <ul class="tight small">
          <li>
            The engine is deterministic. The same patient, the same dose and the same elapsed time always give
            the same answer; there is no noise and no randomness anywhere.
          </li>
          <li>
            Everything on the monitor is calculated, including the arterial waveform. When the pulse pressure
            narrows it is because the model's stroke volume fell.
          </li>
          <li>
            The mechanism panel never asserts a direction. It reads the change off the numbers, so if the
            model does something a textbook would not predict, the panel says so rather than papering over it.
          </li>
          <li>
            Doses are delivered doses. Changing the concentration of the bag while holding the delivered dose
            changes nothing in the patient, which is the one piece of pump arithmetic worth internalising.
          </li>
          <li>
            Concentrations and dose ranges are educational defaults, not anyone's protocol. Local practice
            differs and the defaults here are configurable in the source.
          </li>
        </ul>
      </Card>

      <Card title="Limitations worth keeping in mind">
        <ul class="tight small">
          <li>
            A lumped model has no regional circulation. Two regions are gestured at — the gut, through an
            oxygen-delivery index below which lactate is produced, and the kidney, through a perfusion pressure
            below which a diuretic does nothing — but neither has a blood flow of its own, the fingers are only a
            cumulative exposure to vasoconstriction, and there is no cerebral circulation at all. Regional
            perfusion is where several of these drugs do their real damage, and this is not a model of it.
          </li>
          <li>
            Dose–response parameters are fitted to produce clinically described behaviour. They are not
            measured affinities and the model does not pretend to know receptor occupancy.
          </li>
          <li>
            Lactate is modelled as delivery-dependent production plus a β₂ term plus whatever the illness
            contributes. Real lactate kinetics are more complicated and considerably less obedient.
          </li>
          <li>
            Nothing adapts, and the illness never resolves. There is no tolerance, no receptor downregulation and
            no acidosis-induced catecholamine resistance. Some injuries do recover when the cause is removed —
            contractility derated by a poor myocardial supply-and-demand ratio, and the lactate from an ischaemic
            gut — but the septic patient stays septic and the infarcted ventricle stays infarcted for as long as
            you watch them.
          </li>
          <li>
            The full list of constants, with how well established each one is, is on{' '}
            <a href={href('/model')}>the model page</a>.
          </li>
        </ul>
      </Card>

      <Card title="Evidence">
        <p class="small">
          Every reference in the application was checked against its PubMed record. Trial findings are reported
          as the sources state them, including the ones that found no difference, and guideline wording is
          quoted rather than paraphrased. Where a mechanism is described without an outcome trial behind it —
          vasopressin's relative pulmonary sparing, for instance — the pages say so.
        </p>
        <p class="small">
          The physiological, randomised and guideline claims are deliberately kept apart on the{' '}
          <a href={href('/evidence')}>evidence pages</a>. They answer different questions and conflating them is
          how teaching goes wrong.
        </p>
      </Card>

      <Card title={`All references (${ids.length})`}>
        <RefList ids={ids} />
      </Card>

      <Card title="Technical">
        <p class="small">
          TypeScript and Preact, no runtime dependencies beyond that. The engine in <code>src/engine</code> is
          independent of the interface and is exercised by unit tests covering the core equations, the
          dose-and-concentration arithmetic, the direction of each drug's effects and the stability of the
          integration. It is one of several physiology laboratories hosted on this site, alongside the ECG
          and renal laboratories.
        </p>
      </Card>
    </main>
  );
}
