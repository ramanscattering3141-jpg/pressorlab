// The physiology primer: the tables a learner should be able to read before touching a pump.
//
// Two rules hold this file together.
//
//  1. Nothing here states a number that the engine also calculates. Where a table says what happens
//     to cardiac output or SVR in a given state, it says only the direction, and tests/physiology.
//     test.ts runs the engine on that state and fails if the direction is wrong. A table and the
//     simulator cannot disagree.
//  2. Which drugs act at which receptor is not written down here at all. The primer reads it out of
//     the engine's own receptor vectors, so the teaching table is the model.

import type { Haemodynamics } from '../engine/types';

export type Dir = 'up' | 'down' | 'same' | 'variable';

export const DIR_SYMBOL: Record<Dir, string> = {
  up: '↑',
  down: '↓',
  same: '→',
  variable: '↕',
};

export const DIR_WORD: Record<Dir, string> = {
  up: 'raised',
  down: 'lowered',
  same: 'roughly unchanged',
  variable: 'either direction',
};

/* ------------------------------------------------------------------ receptors */

export interface ReceptorRow {
  /** The engine's key, so the drug column can be generated from the model. */
  key: 'a1' | 'a2' | 'b1' | 'b2' | 'v1' | 'pde3';
  name: string;
  family: string;
  transduction: string;
  secondMessenger: string;
  sites: string;
  effect: string;
  /** The thing most often got wrong about it. */
  catch: string;
  refs: string[];
}

export const RECEPTOR_ROWS: ReceptorRow[] = [
  {
    key: 'a1',
    name: 'α₁-adrenergic',
    family: 'G protein-coupled',
    transduction: 'Gq → phospholipase C',
    secondMessenger: 'IP₃ and DAG → intracellular Ca²⁺',
    sites: 'Arteriolar and venous smooth muscle; myocardium (weak positive inotropy)',
    effect: 'Arteriolar constriction raises SVR. Venous constriction squeezes blood out of the unstressed volume, raising mean systemic filling pressure and venous return.',
    catch: 'The venous effect is the one people forget. A pure α₁ agonist raises preload as well as afterload, which is why its effect on cardiac output depends entirely on how good the ventricle is. As with α₂, the model carries only the vascular action: the weak myocardial inotropy is described here and is not simulated.',
    refs: ['ruffolo1987', 'magder2016'],
  },
  {
    key: 'a2',
    name: 'α₂-adrenergic',
    family: 'G protein-coupled',
    transduction: 'Gi → inhibits adenylyl cyclase',
    secondMessenger: 'Falling cAMP',
    sites: 'Presynaptic sympathetic terminals; postjunctional vascular smooth muscle',
    effect: 'Postjunctional receptors constrict vessels. Presynaptic receptors reduce further noradrenaline release.',
    catch: 'The same receptor family does opposite things depending on where it sits. The model carries only the vascular (postjunctional) action.',
    refs: ['ruffolo1987'],
  },
  {
    key: 'b1',
    name: 'β₁-adrenergic',
    family: 'G protein-coupled',
    transduction: 'Gs → adenylyl cyclase',
    secondMessenger: 'cAMP → protein kinase A',
    sites: 'Myocardium, sinoatrial and atrioventricular node',
    effect: 'More Ca²⁺ per beat: contractility rises (end-systolic elastance), relaxation quickens, rate rises, conduction speeds up.',
    catch: 'Inotropy and chronotropy come together, and both raise myocardial oxygen demand. A faster heart also has less time to fill.',
    refs: ['suga1974', 'burkhoff2005'],
  },
  {
    key: 'b2',
    name: 'β₂-adrenergic',
    family: 'G protein-coupled',
    transduction: 'Gs → adenylyl cyclase',
    secondMessenger: 'cAMP → protein kinase A',
    sites: 'Vascular smooth muscle (skeletal muscle beds), bronchi, skeletal muscle, liver',
    effect: 'Vasodilatation, which lowers SVR. Also drives glycogenolysis and Na⁺/K⁺-ATPase, raising lactate and lowering potassium with no oxygen debt behind it.',
    catch: 'A β₂-mediated lactate rise is aerobic. It is a pharmacological effect, not evidence of worsening hypoperfusion — read it with the SvO₂ and the cardiac output.',
    refs: ['levy2005', 'levy1997'],
  },
  {
    key: 'v1',
    name: 'V₁ₐ vasopressin',
    family: 'G protein-coupled',
    transduction: 'Gq → phospholipase C',
    secondMessenger: 'IP₃ and DAG → intracellular Ca²⁺',
    sites: 'Vascular smooth muscle',
    effect: 'Vasoconstriction by the same intracellular route as α₁, without touching any adrenergic receptor.',
    catch: 'No β activity at all, so no inotropy, no chronotropy, and nothing to offset the fall in cardiac output when afterload rises in a weak ventricle. V₂ receptors, in the renal collecting duct, are a separate story and are not part of the haemodynamic model.',
    refs: ['russell2019', 'dunser2009'],
  },
  {
    key: 'pde3',
    name: 'Phosphodiesterase-3',
    family: 'Intracellular enzyme, not a receptor',
    transduction: 'Inhibition blocks cAMP breakdown',
    secondMessenger: 'cAMP accumulates downstream of the receptor',
    sites: 'Myocardium, vascular and pulmonary smooth muscle',
    effect: 'Inotropy and faster relaxation in the heart; vasodilatation in the systemic and pulmonary beds. An inodilator.',
    catch: 'It works downstream of the β receptor, so it still works during β-blockade and receptor downregulation. It is cleared renally, so its effect long outlasts the infusion in renal failure.',
    refs: ['overgaard2008', 'cox2013'],
  },
];

/* ------------------------------------------------------------------ variables */

export interface VariableRow {
  symbol: string;
  name: string;
  unit: string;
  usual: string;
  determinants: string;
  /** What it cannot tell you on its own. */
  blindSpot: string;
}

export const VARIABLE_ROWS: VariableRow[] = [
  {
    symbol: 'MAP',
    name: 'Mean arterial pressure',
    unit: 'mmHg',
    usual: '70–105',
    determinants: 'Cardiac output × SVR, plus the right atrial pressure it drains to',
    blindSpot: 'Pressure is not flow. A normal MAP held up by vasoconstriction can sit on top of a cardiac output that is far too low.',
  },
  {
    symbol: 'CO',
    name: 'Cardiac output',
    unit: 'L/min',
    usual: '4.0–8.0',
    determinants: 'Heart rate × stroke volume',
    blindSpot: 'Says nothing about whether the output is enough for this patient\u2019s oxygen consumption. Read it against SvO₂ and lactate.',
  },
  {
    symbol: 'SV',
    name: 'Stroke volume',
    unit: 'mL',
    usual: '60–100',
    determinants: 'Preload (end-diastolic volume), contractility (end-systolic elastance), afterload (arterial elastance), and the filling time the heart rate allows',
    blindSpot: 'A fall in stroke volume does not say which of the four changed. That is what the physiology lab is for.',
  },
  {
    symbol: 'SVR',
    name: 'Systemic vascular resistance',
    unit: 'dyn·s·cm⁻⁵',
    usual: '800–1200',
    determinants: 'Arteriolar tone, blood viscosity, vessel calibre',
    blindSpot: 'It is calculated from MAP, CVP and CO, not measured. Any error in cardiac output goes straight into it, and a reflex change in tone can mask a drug\u2019s direct effect.',
  },
  {
    symbol: 'CVP',
    name: 'Central venous pressure',
    unit: 'mmHg',
    usual: '2–8',
    determinants: 'Where the venous return curve crosses the cardiac function curve: filling, venous tone and right ventricular function together',
    blindSpot: 'It is not a volume, and it does not predict whether a fluid bolus will help. A high CVP can mean a full patient or a failing right ventricle.',
  },
  {
    symbol: 'Pmsf',
    name: 'Mean systemic filling pressure',
    unit: 'mmHg',
    usual: '8–12',
    determinants: 'Stressed volume ÷ venous compliance: blood volume minus unstressed volume, over the compliance of the venous system',
    blindSpot: 'Not measured at the bedside in routine care. The simulator shows it because the pressure gradient for venous return, Pmsf − CVP, is the quantity that actually drives flow back to the heart.',
  },
  {
    symbol: 'PAOP',
    name: 'Pulmonary artery occlusion pressure',
    unit: 'mmHg',
    usual: '6–12',
    determinants: 'Left atrial pressure: LV end-diastolic volume acting on LV diastolic stiffness',
    blindSpot: 'A stiff ventricle gives a high PAOP at a normal volume. Pressure and volume part company whenever compliance changes.',
  },
  {
    symbol: 'SvO₂',
    name: 'Mixed venous oxygen saturation',
    unit: '%',
    usual: '65–75',
    determinants: 'The balance of oxygen delivery (CO × haemoglobin × saturation) against consumption',
    blindSpot: 'It falls when delivery drops but also when consumption rises. In sepsis it can be normal or high while tissue is still not using the oxygen.',
  },
  {
    symbol: 'Lactate',
    name: 'Arterial lactate',
    unit: 'mmol/L',
    usual: '< 2.0',
    determinants: 'Anaerobic production when delivery falls below a critical threshold, aerobic β₂-driven glycolysis, and hepatic and renal clearance',
    blindSpot: 'Two very different mechanisms raise it. Adrenaline raises lactate in a well-perfused patient; so does a patient who is dying of low flow.',
  },
];

/* ------------------------------------------------------------------ equations */

export interface EquationRow {
  formula: string;
  reads: string;
  note: string;
}

export const EQUATION_ROWS: EquationRow[] = [
  {
    formula: 'CO = HR × SV ÷ 1000',
    reads: 'Flow is beats times the volume each beat ejects. The thousand converts millilitres a minute to litres a minute, and it is the same arithmetic the mechanism panel prints.',
    note: 'A rate rise only raises output while filling time still allows the same stroke volume. In this model it stops paying: take a healthy adult from 60 to 120 beats a minute and the output rises 5.0 to 6.0 L/min, and from 120 to the model\'s ceiling of 170 it gains 0.1 more while stroke volume falls from 50 mL to 36. The fall on the far side of the plateau is real physiology this model does not reach, because it will not run a sinus rate above 170.',
  },
  {
    formula: 'MAP ≈ (CO × SVR ÷ 80) + CVP',
    reads: 'Pressure is the product of flow and resistance, on top of the pressure it drains to.',
    note: 'Rearranged, this is how SVR is reported at the bedside. It is a derived number, not a measurement.',
  },
  {
    formula: 'VR = (Pmsf − CVP) ÷ RVR',
    reads: 'Venous return is driven by the gradient from the filled venous system to the right atrium.',
    note: 'Raising CVP without raising Pmsf narrows that gradient. This is why a failing right ventricle reduces its own filling.',
  },
  {
    formula: 'Pmsf = (V − V₀) ÷ C',
    reads: 'Filling pressure is the stressed volume divided by venous compliance.',
    note: 'Venoconstriction shifts volume out of V₀ into the stressed compartment. It raises preload without a drop of fluid.',
  },
  {
    formula: 'SV = [Ees(EDV − V₀) − P_down] ÷ (Ees + Ea)',
    reads: 'Stroke volume is set by where the end-systolic pressure–volume relation meets the afterload line.',
    note: 'Ees is contractility, Ea is effective arterial elastance. The weaker the ventricle, the more of any rise in Ea comes out of stroke volume.',
  },
  {
    formula: 'DO₂ = CO × (1.34 × Hb × SaO₂ + 0.003 × PaO₂)',
    reads: 'Oxygen delivery is flow times content.',
    note: 'Three of these can be fixed without a pressor. Anaemia and hypoxaemia are treated as what they are. The dissolved term is written here because it is part of the physiology; the simulator leaves it out, because it has no arterial oxygen tension to put in it, and it is worth about 1.5% of content at a normal one.',
  },
];

/* ------------------------------------------------------------------ shock patterns */

/** The directions a shock state moves each variable, relative to a healthy adult. */
export interface ShockPattern {
  /** Matches a scenario id, so the simulator can load the same patient. */
  scenarioId: string;
  label: string;
  mechanism: string;
  causes: string;
  claims: Partial<Record<keyof Pick<Haemodynamics, 'cardiacOutput' | 'svr' | 'cvp' | 'wedge' | 'svo2' | 'lactate'>, Dir>>;
  firstMove: string;
  trap: string;
  /** How to read the pattern when the textbook version and this patient differ. */
  reading?: string;
  refs: string[];
}

export const SHOCK_PATTERNS: ShockPattern[] = [
  {
    scenarioId: 'septic',
    label: 'Distributive (septic)',
    mechanism: 'Vasoplegia and venodilatation: arteriolar tone collapses and volume shifts into the unstressed compartment.',
    causes: 'Sepsis, anaphylaxis, neurogenic shock, post-cardiopulmonary bypass vasoplegia, liver failure',
    claims: { cardiacOutput: 'up', svr: 'down', cvp: 'same', svo2: 'down', lactate: 'up' },
    firstMove: 'Restore the arteriolar tone that was lost, after assessing fluid status. Noradrenaline is the first-line agent in the Surviving Sepsis Campaign recommendations.',
    trap: 'Reading SvO₂ as a flow monitor. It is a balance, and in sepsis both sides of the balance have moved.',
    reading: 'The textbook pattern for pure vasoplegia is a normal or high SvO₂, because a high cardiac output delivers more oxygen than is being consumed. This patient has a raised oxygen consumption as well, and the model takes delivery and consumption together, so the SvO₂ it produces is low despite the high output. Raise the cardiac output in the simulator and watch it recover; lower the oxygen consumption in the physiology lab and watch it recover faster. The CVP in this patient barely moves: venodilatation lowers the filling pressure while the dilated arterial bed and high flow raise it, and in the model the two roughly cancel.',
    refs: ['ssc2026', 'debacker2010', 'vincent2013'],
  },
  {
    scenarioId: 'cardiogenic',
    label: 'Cardiogenic',
    mechanism: 'The pump fails: end-systolic elastance falls, so stroke volume falls and blood backs up behind the left ventricle.',
    causes: 'Myocardial infarction, decompensated cardiomyopathy, myocarditis, arrhythmia, valve failure',
    claims: { cardiacOutput: 'down', svr: 'up', cvp: 'up', wedge: 'up', svo2: 'down', lactate: 'up' },
    firstMove: 'Enough pressure to perfuse the coronaries, then flow. Raising afterload alone costs this ventricle stroke volume.',
    trap: 'The high SVR is the body compensating, not the disease. Treating it as the target and vasodilating a patient with no pressure reserve is how this goes wrong.',
    refs: ['mathew2021', 'levy2018', 'jentzer2021'],
  },
  {
    scenarioId: 'rvfailure',
    label: 'Right ventricular failure',
    mechanism: 'The right ventricle cannot push against a raised pulmonary resistance. It dilates, the septum shifts, and left-sided filling falls.',
    causes: 'Pulmonary embolism, acute respiratory distress syndrome, right ventricular infarction, chronic pulmonary hypertension decompensating',
    claims: { cardiacOutput: 'down', cvp: 'up', wedge: 'down', svo2: 'down', lactate: 'up' },
    firstMove: 'Keep the systemic pressure above the pulmonary one so the right coronary still perfuses, and lower pulmonary resistance where you can.',
    trap: 'A high CVP with an empty left heart is not a patient who needs more fluid. More filling stretches an already dilated ventricle and worsens the septal shift.',
    refs: ['leopold2018', 'cecconi2014'],
  },
  {
    scenarioId: 'haemorrhage',
    label: 'Hypovolaemic (haemorrhagic)',
    mechanism: 'Stressed volume is lost, so mean systemic filling pressure falls and venous return falls with it.',
    causes: 'Haemorrhage, severe dehydration, burns, third-space losses',
    claims: { cardiacOutput: 'down', svr: 'up', cvp: 'down', wedge: 'down', svo2: 'down', lactate: 'up' },
    firstMove: 'Replace what was lost and stop the loss. A vasoconstrictor borrows pressure against a volume deficit; it does not fill the tank.',
    trap: 'Reflex vasoconstriction can hold the blood pressure near normal until a large fraction of the volume is gone. The pressure is the last thing to fall and the worst thing to follow.',
    refs: ['vincent2013', 'cecconi2014'],
  },
  {
    scenarioId: 'mixed',
    label: 'Mixed: vasodilatory with myocardial dysfunction',
    mechanism: 'Low arteriolar tone and a weak ventricle at the same time. Each drug that fixes one can make the other worse.',
    causes: 'Septic cardiomyopathy, sepsis in a patient with existing heart failure, post-arrest syndrome',
    claims: { svr: 'down', cvp: 'same', svo2: 'down', lactate: 'up' },
    firstMove: 'Treat the two problems with two drugs rather than more of one. A vasopressor for tone and an inotrope or inodilator for flow.',
    trap: 'Pushing the vasopressor alone raises MAP while SvO₂ keeps falling. The pressure target is met and the patient is no better perfused.',
    reading: 'The CVP sits near normal here, between the venodilatation pulling it down and the weak ventricle pushing it up. A normal filling pressure in this patient is the sum of two abnormalities, not the absence of either.',
    refs: ['ssc2026', 'vincent2013'],
  },
];

/** Shock states the simulator does not model, stated so their absence is not read as a claim. */
export const SHOCK_NOT_MODELLED = [
  'Obstructive shock, where filling is mechanically prevented: cardiac tamponade, tension pneumothorax, massive pulmonary embolism. The model has no pericardial constraint and no intrathoracic pressure, so a tamponade cannot be built from its parameters. The right ventricular failure case shows the downstream consequences of an acutely overloaded right heart, which is the part of massive pulmonary embolism the model can represent.',
  'Cytopathic or dysoxic states, where oxygen is delivered but not used. The oxygen model is extraction-limited, so it assumes tissue can use what arrives.',
];
