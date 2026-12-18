# PressorLab

An interactive cardiovascular pharmacology and haemodynamic simulator. Change a dose, and a simulated
patient responds; the application then explains the receptor physiology that produced the response.

**Open:** https://ramanscattering3141-jpg.github.io/pressorlab/

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # the engine, dosing, drug, explanation and content tests
npm run build    # static site in dist/
npm run smoke    # headless crawl of every route, desktop and phone width
```

Preact and TypeScript, built with Vite. One runtime dependency. Everything runs in the browser: there
is no server, no account and no data collection, and the built site is a folder of static files.

> **Educational simulator.** The patient is a simplified mathematical model. Its numbers illustrate
> physiological relationships; they are not validated clinical predictions and must not be used to
> guide the treatment of any patient. Not a medical device and not a clinical decision-support system.

## What it is

Vasopressor teaching is usually a table — this drug raises the pressure, that one raises the output.
The table is not wrong, but it hides the mechanism, and the mechanism is what tells you when the table
will mislead you. Here a drug has receptors and nothing else. Every haemodynamic change is calculated
from the same circulation, so the same drug in a different patient gives a different answer, as it does
at the bedside: phenylephrine raises the pressure of a healthy adult at a modest cost in output, and
raises the pressure of a patient in cardiogenic shock while their lactate climbs.

Six drugs: norepinephrine (noradrenaline), epinephrine (adrenaline), dobutamine, milrinone,
vasopressin and phenylephrine.

Eight sections, in the order they are meant to be used: the physiology primer (the landing page), the
simulator, five clinical cases, the physiology laboratory, a medication comparison, the clinical
evidence, a full account of the model, and the limitations.

### The primer

The primer is four tables — receptors, the variables on the monitor, the equations that connect them,
and the haemodynamic fingerprint of each kind of shock — followed by a live pressure–volume loop and
venous-return plot of the patient currently running.

Two rules keep it honest, and both are enforced by `tests/physiology.test.ts`:

- The drug column of the receptor table is generated from the engine's own receptor vectors. It is
  not typed out, so it cannot describe a drug the simulator does not have.
- Every arrow in the shock-pattern table is produced by running the simulator on that case and
  comparing it with a healthy adult. If the model and the table disagree, the build fails and the
  table is wrong. This is the same rule the mechanism panel follows.

Where the model's answer differs from the textbook pattern, the table says so and explains why rather
than quietly asserting the textbook version. The septic patient's SvO₂ is the worked example.

### Interface decisions, and why

- **The arterial trace is a switch, not a fixture.** A trace that moves every frame helps when the
  question is about waveform morphology and distracts when the question is about mechanism; cognitive
  load theory's coherence principle is to remove material the current task does not need (van
  Merriënboer & Sweller, *Med Educ* 2010, PMID 20078759; Young et al., AMEE Guide 86, *Med Teach*
  2014, PMID 24593808). It defaults to off under `prefers-reduced-motion`, and the setting persists.
  Hiding it stops the waveform component rendering at all; the numbers are untouched either way.
- **Two display densities.** Focused shows eight numbers, full adds PAOP, PVR and SvO₂ — the
  expertise reversal effect, where scaffolding that helps a novice is redundant for a more
  experienced learner.
- **Colour is never the only signal.** Every out-of-range value carries a direction arrow as well as
  a colour, because red-green colour vision deficiency affects roughly one man in twelve.
- **Monitor colours follow bedside convention** where one exists: green for heart rate, red for
  arterial pressure, yellow for saturation.

## The engine

`src/engine/` is independent of the interface. It takes a patient and a set of delivered doses, and
returns haemodynamics. It is deterministic: the same inputs always give the same patient.

```
engine/
  types.ts         receptors, drugs, patient parameters, the haemodynamic result
  config.ts        every constant, each labelled measured / derived / assumption, with a note
  pharmacology.ts  the six drugs: receptor dose–response curves, pharmacokinetics, dose arithmetic
  effects.ts       the only route from a receptor to the circulation (COUPLING)
  circulation.ts   the circulation: venous return, both ventricles, pressures, oxygen transport
  simulate.ts      the clock, the drug compartments, the baroreflex, lactate, compartment volumes
  scenarios.ts     five patients
  explain.ts       the explanation generator
content/
  refs.ts          43 references, each verified against its PubMed record
  drugs.ts         the pharmacology of each drug in prose
  evidence.ts      trial cards and guideline statements
```

### The circulation

A lumped two-compartment loop, solved every 100 ms.

- Mean systemic filling pressure = (systemic blood volume − unstressed volume) ÷ systemic compliance.
  Venous capacitance sets how much of the blood volume is unstressed, which is how venoconstriction
  raises preload without adding a drop of fluid.
- Venous return = (P<sub>msf</sub> − P<sub>ra</sub>) ÷ resistance to venous return. Right atrial
  pressure is found by bisection on the pressure at which right ventricular output crosses venous
  return; that crossing point is drawn on the physiology page.
- Each ventricle is a time-varying elastance ejecting against the arterial elastance of its own
  circuit: SV = [E<sub>es</sub>(EDV − V₀) − P<sub>downstream</sub>] ÷ (E<sub>es</sub> + E<sub>a</sub>),
  with E<sub>a</sub> = R ÷ (T − t<sub>s</sub>/2). Filling follows an exponential EDPVR, scaled by
  diastolic time, so a tachycardia limits filling.
- The right ventricle is solved first, against the left atrial pressure as its downstream load: a left
  ventricle that cannot clear its atrium limits right ventricular output. A distended right ventricle
  then stiffens the left through the shared septum.
- MAP = CO × SVR + P<sub>ra</sub>; the arterial waveform is a two-element Windkessel driven by the
  simulated stroke volume, resistance, compliance and rate.
- Oxygen: DO₂ = CO × content; consumption is met until extraction reaches its ceiling, after which the
  patient runs an oxygen debt. Lactate rises from oxygen delivery below a critical index, from β₂
  stimulation, and from whatever the illness itself produces.

### The drugs

Each drug is a vector of receptor dose–response curves (Hill functions of the delivered dose) plus two
first-order compartments: a plasma compartment with the drug's time constant and an effect site that
chases it. Receptor activities combine competitively rather than additively, so two α agonists together
do less than the sum of their parts. Milrinone's plasma time constant scales with creatinine clearance.

The receptor-to-physiology gains live in one table (`COUPLING` in `effects.ts`) and are shown in the
application. **No drug has a blood-pressure effect of its own.** A drug raises the pressure because its
receptors raise arteriolar tone or recruit venous volume or raise contractility, and the model then works
out what that does.

The dose–response parameters are not measured receptor affinities, and the application says so wherever
it shows them. They were chosen so that the clinical dose ranges produce changes of the size reported in
human haemodynamic studies, and so that each drug's receptor balance matches its described pharmacology.

### The explanation engine

`explain.ts` imports the simulation, never the other way round. Every statement it makes about a
direction of change is read off the numbers the model produced. If the model says stroke volume fell
when a textbook would have predicted a rise, the explanation says it fell and explains why it happened
in this patient. `tests/pressor/explain.test.ts` sweeps every drug across four patients and checks that
no claimed direction contradicts the numbers.

## Pump arithmetic

Each pump holds a concentration and a rate; the delivered dose is calculated from them, and the dose is
the only thing the engine sees. Making the same drug up at a different concentration and adjusting the
rate to keep the dose changes nothing in the patient, to ten decimal places — there is a test for it.
Changing the rate at a fixed concentration changes the dose, and the patient notices.

The concentrations and dose ranges are educational defaults, listed in `pharmacology.ts`. They are not
anyone's protocol; local practice differs, and the application says so next to the dose slider.

## Evidence

Every reference was checked against its PubMed record before it was written down: PMID, authors, journal,
volume, pages, year and DOI. Three kinds of claim are kept apart — physiological measurement, randomised
outcome evidence and guideline recommendation — because they answer different questions. Trial cards give
design, population, intervention, comparator, primary outcome, findings, limitations, and explicitly what
each study does and does not establish, including the trials that found no difference. Guideline wording
is quoted, with its strength and the certainty of evidence, from the 2026 Surviving Sepsis Campaign
guidelines (checked rather than assumed, alongside the 2021 edition) — and where the guideline makes no
recommendation about a drug, the pages say that too.

## Tests

```bash
npm test
npm run smoke                 # against a dev server
node tools/smoke.mjs dist     # against the built site
```

- `circulation.test.ts` — the core equations, the Starling and afterload relationships, venous return,
  numerical stability over an hour of severe shock, waveform bounds.
- `dosing.test.ts` — rate/dose/concentration/weight conversions, and the concentration-independence
  requirement end to end through the engine.
- `drugs.test.ts` — the direction of each drug's effects, dose-dependence, washout, renal clearance,
  combinations, and the same drug behaving differently in different patients.
- `explain.test.ts` — the explanation never contradicts the numbers.
- `content.test.ts` — every cited reference exists, trial cards are complete, spelling convention.
- `physiology.test.ts` — the primer's shock-pattern table is run against the engine, arrow by arrow,
  and the receptor table is checked against the engine's receptor list.

`tools/smoke.mjs` also drives the interface: it loads a septic patient, starts noradrenaline, changes
the bag concentration and asserts the delivered dose did not move, then hides the arterial trace and
checks the numbers survive and the setting persists across a reload.

## Limitations

The model has no regional circulation, so it says nothing about gut, kidney or brain perfusion. It has
no coronary flow, no arrhythmia, no tolerance or receptor downregulation, no acidosis-induced
catecholamine resistance, and no fluid shifts beyond the two compartments. Vasopressin's V₂ effects are
described but not simulated: there is no kidney. The full list, with every constant and how well
established it is, is on the application's own *The model* page.

## Deployment

`.github/workflows/deploy.yml` runs the tests and the build on every push and pull request, and
publishes `dist/` to GitHub Pages from `main`. One-time setup in the repository:
**Settings → Pages → Build and deployment → Source: GitHub Actions**.

Because the router keeps the route in the URL fragment and assets are built with relative paths, the
same `dist/` folder works unchanged at a domain root, at a project path such as `/pressorlab/`, or
behind any other static host.
