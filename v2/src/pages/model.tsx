// What the model assumes, in full. Every number the engine uses is listed here with a label saying
// whether it is measured, derived from measured quantities, or an assumption made to get a working
// simulation. The assumptions are the ones to argue with.

import { documentedConstants } from '../engine/config';
import { COUPLING } from '../engine/effects';
import { DRUGS } from '../engine/pharmacology';
import { DRUG_IDS, RECEPTOR_LABEL, RECEPTORS } from '../engine/types';
import { Card, Pill, RefList } from '../ui/kit';

export function ModelPage() {
  const constants = documentedConstants();
  const groups = [...new Set(constants.map((c) => c.group))];

  return (
    <main class="page reading">
      <h1>The model</h1>
      <p class="small" style="max-width:70ch">
        A lumped-parameter circulation solved every 100 ms. Venous return follows the gradient from mean
        systemic filling pressure to right atrial pressure; each ventricle is a time-varying elastance that
        ejects against the arterial elastance of its circuit; the two ventricles are joined through the
        pulmonary compartment and through the shared septum. Drugs act only by changing the patient's own
        properties — tone, capacitance, contractility, relaxation, rate — never by adding a blood-pressure
        effect of their own.
      </p>

      <Card title="Where the numbers come from" class="stack">
        <p class="small">
          Every constant on this page, every dose–response parameter, every concentration the pumps offer and
          every reference the evidence pages cite are collected in one sheet, generated from the source code
          so that it cannot drift from what the engine actually runs. It also lists, by name, the values that
          have no published source.
        </p>
        <p class="small">
          <a
            href="https://github.com/ramanscattering3141-jpg/pressorlab/blob/main/v2/docs/sources.md"
            target="_blank"
            rel="noreferrer"
          >
            Sources for every value in the model
          </a>{' '}
          <span class="tiny muted">(opens on GitHub)</span>
        </p>
      </Card>

      <Card title="Core equations" class="stack">
        <ul class="tight small">
          <li>Cardiac output = heart rate × stroke volume ÷ 1000</li>
          <li>MAP ≈ (cardiac output × SVR ÷ 80) + CVP, with SVR in dyn·s·cm⁻⁵</li>
          <li>Mean systemic filling pressure = (systemic blood volume − unstressed volume) ÷ systemic compliance</li>
          <li>Venous return = (mean systemic filling pressure − right atrial pressure) ÷ resistance to venous return</li>
          <li>Stroke volume = [Ees × (EDV − V₀) − downstream pressure] ÷ (Ees + Ea), with Ea = R ÷ (T − t<sub>s</sub>/2)</li>
          <li>End-diastolic pressure = stiffness × P₀ × (e^(k(V − V₀)) − 1)</li>
          <li>
            DO₂ = cardiac output × 1.34 × haemoglobin × SaO₂, with no dissolved-oxygen term; SvO₂ = SaO₂ ×
            (1 − VO₂ ÷ DO₂), with extraction capped
          </li>
        </ul>
        <p class="tiny muted">
          Right atrial pressure is found by bisection on the pressure at which right ventricular output equals
          venous return; the left ventricle is then solved against the pulmonary venous pressure that results.
        </p>
        <p class="tiny muted">
          One number in the oxygen limb is worth knowing about before you read lactate off this monitor. The
          delivery below which the model starts making lactate is set at 330 mL/min/m², the figure usually
          taught, which comes from pooled group data. Ronco and colleagues measured it in individual patients
          and found it much lower — around 4 mL/min/kg, nearer 170 mL/min/m² for an adult — and said plainly
          that the pooled figure is too high. The model keeps the higher one because the threshold and the
          lactate yield beneath it were calibrated as a pair against the concentrations seen at the bedside.
          The honest consequence is that this patient turns anaerobic earlier than the measurements say a real
          one would, so read the lactate here as a direction of travel rather than as a number to act on.
        </p>
        <RefList ids={['ronco1993']} />
      </Card>

      <Card title="Dose–response parameters" class="scroll-x">
        <p class="small">
          Each drug acts through a Hill function of the <em>delivered dose</em> for each receptor. These
          parameters are not measured receptor affinities, and the model makes no claim that they are. They
          were chosen so that the clinical dose ranges produce changes of the size reported in human
          haemodynamic studies, and so that each drug's relative receptor balance matches its described
          pharmacology.
        </p>
        <table class="data">
          <thead>
            <tr>
              <th>Drug</th>
              <th>Dose unit</th>
              <th class="num">Range</th>
              {RECEPTORS.map((r) => (
                <th key={r} class="num">
                  {RECEPTOR_LABEL[r]}
                  <div class="tiny muted">EC₅₀ · E<sub>max</sub></div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DRUG_IDS.map((id) => {
              const d = DRUGS[id];
              return (
                <tr key={id}>
                  <td style={`color:${d.textColour}; font-weight:600`}>{d.short}</td>
                  <td class="tiny">{d.doseUnit}</td>
                  <td class="num tiny">
                    {d.doseRange.min}–{d.doseRange.max}
                  </td>
                  {RECEPTORS.map((r) => {
                    const dr = d.receptors[r];
                    return (
                      <td key={r} class="num tiny">
                        {dr ? `${dr.ec50} · ${dr.emax}` : '—'}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Card title="Pharmacokinetics" class="scroll-x">
        <table class="data">
          <thead>
            <tr>
              <th>Drug</th>
              <th class="num">Plasma τ (min)</th>
              <th class="num">k<sub>e0</sub> (/min)</th>
              <th class="num">Renal fraction</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {DRUG_IDS.map((id) => {
              const d = DRUGS[id];
              return (
                <tr key={id}>
                  <td style={`color:${d.textColour}; font-weight:600`}>{d.short}</td>
                  <td class="num">{d.pk.plasmaTau}</td>
                  <td class="num">{d.pk.ke0}</td>
                  <td class="num">{d.pk.renalFraction.toFixed(2)}</td>
                  <td class="tiny">{d.pk.note}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <Card title="Receptor-to-physiology coupling" class="stack">
        <p class="small">
          The gains below are the only route from a receptor to the circulation. A negative gain opposes the
          property. They are gains, not measurements.
        </p>
        {Object.entries(COUPLING).map(([key, term]) => (
          <div key={key}>
            <div class="row" style="gap:6px">
              <strong class="small">{term.label}</strong>
              {(Object.entries(term.gains) as Array<[string, number]>).map(([r, g]) => (
                <Pill key={r} title={`${g > 0 ? 'increases' : 'opposes'} ${term.label.toLowerCase()}`}>
                  {RECEPTOR_LABEL[r as keyof typeof RECEPTOR_LABEL]} {g > 0 ? '+' : '−'}
                  {Math.abs(g).toFixed(2)}
                </Pill>
              ))}
            </div>
            <p class="tiny muted">{term.note}</p>
          </div>
        ))}
      </Card>

      <Card title="Configuration constants" class="scroll-x">
        <p class="small">
          Labelled by how well established each value is. <Pill>measured</Pill> values come from human
          physiological measurement, <Pill>derived</Pill> ones follow from those, and{' '}
          <Pill kind="assumption">assumption</Pill> marks a number chosen to make the model behave, for which
          a different value would be defensible.
        </p>
        {groups.map((g) => (
          <div key={g}>
            <div class="card-title" style="margin-top:8px">{g}</div>
            <table class="data">
              <thead>
                <tr>
                  <th>Constant</th>
                  <th class="num">Value</th>
                  <th>Unit</th>
                  <th>Basis</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {constants
                  .filter((c) => c.group === g)
                  .map((c) => (
                    <tr key={c.key}>
                      <td class="tiny">{c.key}</td>
                      <td class="num">{c.value}</td>
                      <td class="tiny muted">{c.unit}</td>
                      <td>
                        <Pill kind={c.certainty === 'assumption' ? 'assumption' : ''}>{c.certainty}</Pill>
                      </td>
                      <td class="tiny">{c.note}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ))}
      </Card>

      <Card title="Noradrenaline-equivalent dose">
        <p class="small">
          The summary figure on the simulator converts the running infusions to a single noradrenaline-equivalent
          dose: adrenaline 1:1, phenylephrine 10:1 on a per-kilogram basis, and vasopressin 0.04 units/min counted
          as 0.1 mcg/kg/min. These are the factors suggested by Goradia and colleagues from twenty-one trials that
          compared the pressor potency of two or more agents. The ranges they found across those trials are wide —
          phenylephrine fell anywhere between 1.1 and 16.3 — so a table of this kind is a convention for describing
          vasopressor burden, not a statement of equal potency at the receptor, and published versions differ. The
          figure is displayed; nothing in the model is calculated from it.
        </p>
        <RefList ids={['goradia2021']} />
      </Card>

      <Card title="What the model leaves out">
        <ul class="tight small">
          <li>No pulsatile ventricular interaction beat to beat: the septal term is a steady-state stiffening.</li>
          <li>
            No coronary circulation as a flow. Myocardial supply and demand are a ratio, and contractility is
            derated over minutes when that ratio falls below the reserve a healthy adult has; what is missing is a
            coronary bed, a stenosis in it, and any recovery faster or slower than the single time constant used.
          </li>
          <li>
            No regional blood flows. The gut appears only as an oxygen-delivery index below which lactate is
            produced, and the fingers only as cumulative vasoconstrictor exposure. Neither has a circulation of its
            own, there is no autoregulation, and there is no renal or cerebral flow at all.
          </li>
          <li>No tachyphylaxis, receptor downregulation, acidosis-induced catecholamine resistance or steroid effect.</li>
          <li>
            Rhythm has three states and no irregularity. A sustained arrhythmia index brings on ventricular ectopy
            and then atrial fibrillation, which costs the atrial contribution to filling and does not revert on its
            own; but the rate stays regular, there is no ventricular arrhythmia, and ectopy itself costs nothing
            haemodynamically.
          </li>
          <li>
            The only fluid shift is out of the pulmonary capillaries into the lung, against a capped lymphatic
            return. There is no capillary leak elsewhere, no change in plasma oncotic pressure, and no
            redistribution between the systemic compartments. Inside the lung the filtration is driven by
            pressure alone: there is no permeability term, so the barrier is as tight in the septic patient as
            in the healthy one. That is the most consequential thing missing from this limb, and it matters
            most in exactly the case people reach for first. Brigham and colleagues infused <i>E. coli</i>{' '}
            endotoxin into sheep and saw lung lymph flow run at five times baseline for hours with the
            pulmonary artery and left atrial pressures not significantly raised at all. A septic lung floods
            at filling pressures this model will keep dry. Read a normal wedge and an empty lung-water flag
            here as the model having no mechanism for that injury, not as evidence the lungs are fine.
          </li>
          <li>
            The baroreflex has a rate limb and a vascular tone limb and no inotropic limb. A patient
            20 mmHg below the set point therefore gets a faster heart and tighter vessels and not one
            unit of extra contractility, where a real sympathetic response would also make the
            ventricle squeeze harder. The place this shows is the ejection fraction of the bled
            patient: the loop prints 45 per cent against 58 in the healthy adult, where haemorrhage
            with an intact reflex should preserve the fraction or raise it. A small ventricle also
            ejects a smaller share of itself here because the volume-axis intercept is a fixed
            10 mL, so it weighs more as the chamber empties. Read the ejection fraction in the
            hypovolaemic patients as understated for both reasons.
          </li>
          <li>
            The pulse pressure is built from a two-element Windkessel, and if you estimate this
            model&rsquo;s arterial compliance the way it is estimated at the bedside, by dividing
            stroke volume by pulse pressure, you get about 2.5 mL/mmHg in the healthy adult where the
            compliance the engine actually used is 1.6. The direction is the physiology rather than a
            fault: some of the stroke volume runs off to the periphery while the ventricle is still
            ejecting instead of being stored in the aorta, so the pulse is smaller than stroke volume
            over compliance, and the ratio reads high. Chemla and colleagues found the same ratio
            agrees closely with a more careful measurement in catheterised adults, so the overestimate
            here is larger than theirs and grows as the circulation constricts. Treat the two as
            different quantities that share a name.
          </li>
          <li>
            A fluid bolus here moves the right things in the right order and does not move them far
            enough. Five hundred millilitres into the bled patient gains about 8 per cent of cardiac
            output, into the septic patient about 3, and into the cardiogenic patient under 2, which it
            gives back and more by twenty minutes; the two right-heart cases bank it as central venous
            pressure rather than output. All of that is the right teaching. But a fluid challenge is
            defined clinically by a rise of about 15 per cent, and no patient in this model reaches it,
            so the simulator cannot show you a fluid responder. The reason is in the volume model rather
            than in the fluid: the unstressed venous volume is computed as a share of the volume the
            patient has at that moment, so most of every millilitre you give is assigned to the
            compartment that generates no filling pressure as soon as it arrives. Unstressed volume is
            really a property of the vessels. Use the bolus to see which way a patient moves and what it
            costs the lungs, and do not read the size of the gain.
          </li>
          <li>
            Vasopressin's V₂ effects are described in the drug pages but are not simulated. The kidney is here
            only as something drugs are measured against: creatinine clearance sets how fast the renally cleared
            part of a drug leaves and how high the same infusion settles, and a loop diuretic removes volume at a
            rate that depends on the renal perfusion pressure the circulation arrived at, so a diuretic given to
            an unperfused kidney does nothing. There is no renal blood flow, no urine output, and no water
            handling for V₂ to act on.
          </li>
          <li>
            Afterload costs this model flow on both sides, and costs the right side more. Put phenylephrine into
            the right ventricular failure case and the cardiac output falls from 3.4 to 2.1 L/min while the
            central venous pressure climbs from 13 to 22 — pressure without flow, which is the lesson that case
            exists for. On the left it falls too: in cardiogenic shock the same drug takes the output from 3.4 to
            2.5 while the wedge climbs from 25 to 34. What does not happen on the left is noradrenaline costing
            output. It raises the output at every dose in every case here, cardiogenic shock included, because
            the preload its venoconstriction recruits outweighs the afterload it adds and its β₁ activity adds
            more on top. Contractility does now fall with the load, by two
            routes added in version 2. Myocardial demand is wall stress rather than pressure alone — Laplace,
            so a dilated ventricle costs itself more to beat than a full one at the same pressure — and the
            coronary bed has α₁ receptors of its own, so an α₁ agonist keeps back some of the diastolic
            pressure it appears to deliver. Where a ventricle has coronary reserve, neither matters: the
            healthy patient does not derate at any phenylephrine dose. Where it has none, both do. In the
            mixed case, at a mean pressure of 51, phenylephrine takes about five per cent of contractility away
            at 200 mcg/min and about eleven per cent at 400. In the cardiogenic case the effect is visible on
            the monitor as a dose that stops helping: adrenaline at 0.5 mcg/kg/min lifts the output from 3.4 to
            4.9 L/min, and doubling it to 1.0 drops the output to 4.6 while the wedge climbs from 38 to 39 and
            the ventricular–arterial ratio worsens from 1.57 to 1.72. The extra β₁ is still there; the ventricle
            can no longer afford it. Both of those doses have also already put this patient into atrial
            fibrillation, so both figures carry the cost of that: a ventricle this stiff was getting 28% of its
            filling from the atrium, and the adrenaline that bought the output took the atrium away. The turn
            between the two doses is still the derating, because both are being compared in the same rhythm. What is still missing is the reserve itself: the threshold below which contractility suffers
            was deliberately calibrated low, so that the loop stays inert at every scenario's own baseline,
            and the cardiogenic patient at rest sits only just above it. Read the derating as a guard rail
            that catches the extremes, not as a faithful account of how a failing ventricle meets a load.
          </li>
        </ul>
        <RefList ids={['brigham1979', 'chemla1998']} />
      </Card>

      <Card title="A second thing it was not told: what a vasopressor is worth">
        <p>
          The norepinephrine-equivalent dose in the corner of the screen uses Goradia's factors:
          adrenaline one for one, phenylephrine a tenth, vasopressin two and a half. One number per drug,
          the same for every patient. The engine has never seen them. The equivalence is displayed and
          never simulated, so the same question can be asked of the circulation directly: what dose of each
          drug lifts the mean pressure to exactly where noradrenaline at 0.1 mcg/kg/min puts it, in the
          same patient?
        </p>
        <p>
          The answer is not one number per drug. Phenylephrine stands in for noradrenaline at a ratio of
          about 6.9 in the septic patient, 7.2 after haemorrhage, 9.7 in the mixed picture and 14.5 in
          cardiogenic shock. Vasopressin runs between 1.6 and 2.8 against a published 2.5. Adrenaline is
          the most striking: 0.64 in the septic patient, where its β₂ is working against its own α₁, and
          2.58 in the cardiogenic one, where the β₁ it brings is the thing that was missing. The readout
          calls it parity for both.
        </p>
        <p>
          Two things are worth taking from that. The first is that the published factors are not wrong -
          every phenylephrine ratio above sits inside the 1.1 to 16.3 that Goradia's review actually found
          across its trials, and the vasopressin and adrenaline numbers bracket the published values rather
          than drifting away from them. The engine reaches them from receptor occupancy and a closed
          circulation, having been told none of them.
        </p>
        <p>
          The second is the more useful one at the bedside. Those ranges in the literature are wide because
          the patient is in them. A pure α₁ agonist has no way to help a ventricle that cannot eject, so it
          loses ground against noradrenaline exactly where output rather than tone is the problem; a drug
          with β₁ gains ground in the same place. Read the equivalent dose as a measure of how much
          vasopressor is running, which is what it is for, and not as a claim that two infusions at the same
          equivalent dose are doing the same thing to the patient in front of you.
        </p>
        <RefList ids={['goradia2021']} />
      </Card>

      <Card title="One thing the model was not told, and does anyway">
        <p>
          The coupling between the ventricle and its load is built from Sunagawa's formulation, which was
          fitted to an isolated canine ventricle at a fixed filling volume. Nothing in this engine was
          calibrated against where the optimum of that curve should sit. So it is worth asking what it does
          when you look.
        </p>
        <p>
          Hold the ventricle, the volume and the heart rate still, switch the baroreflex off, and sweep the
          systemic arterial tone from 0.3 to 3.2. The ventricular–arterial ratio moves from 0.18 to about
          1.9. Three things happen at once, and they peak in three different places. Cardiac output is
          highest at the bottom of the range and falls the whole way up. External stroke work peaks at a
          ratio of about 1.55. Work per unit of the rate–pressure product — a rough stand-in for work per
          unit of oxygen bought, not the pressure–volume area the literature uses — peaks at about 0.55.
        </p>
        <p>
          Burkhoff and Sagawa derived two results from an analytical model of the same relationship: that
          stroke work is maximal when the arterial elastance equals the ventricular one, a ratio of 1, and
          that the afterload giving the greatest efficiency is <em>always</em> lower than the one giving the
          most work. The second is the one to check here, because it is a statement about ordering rather
          than about a particular number, and this engine was never told about either. The ordering holds:
          0.55 for efficiency, 1.55 for work. Their oxygen cost is the pressure–volume area and this one is
          the rate–pressure product, so the closeness of 0.55 to the figure usually quoted for the
          efficiency optimum is suggestive and not more than that. The ordering is the real result.
        </p>
        <p>
          The work optimum sitting above their 1 is expected rather than a discrepancy. Their analysis, and
          Sunagawa's experiment before it, holds the filling volume still. Nothing holds it still in a
          closed circulation: raising the arterial tone shifts volume back towards the chest, the ventricle
          fills more, and it keeps gaining work past the point an isolated one would stop.
        </p>
        <p>
          This is also the answer to a question the cardiogenic case raises. It tells you that a ratio above
          about 1.5 means a ventricle badly matched to its load, which sounds odd beside a model whose
          stroke work is maximal at 1.55. Both are true and they are not in conflict. Past 0.55 every extra
          unit of work is bought at a worse exchange rate, and by 1.55 the output is about a quarter below
          where it was at the efficient ratio. The ventricle is doing its most work and the patient is
          getting less blood: that is what badly matched means.
        </p>
        <RefList ids={['sunagawa1983', 'burkhoff1986']} />
      </Card>

      <Card title="Principal sources for the structure">
        <RefList
          ids={[
            'guyton1955',
            'magder2016',
            'suga1974',
            'sunagawa1983',
            'sunagawa1985',
            'smith2004',
            'persichini2012',
            'monnet2011',
            'hamzaoui2010',
          ]}
        />
      </Card>
    </main>
  );
}
