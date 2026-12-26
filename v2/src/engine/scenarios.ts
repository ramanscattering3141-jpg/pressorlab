// Clinical scenarios: a patient's physiology, the story that goes with it, and what the debrief
// should draw attention to. The haemodynamics are not written down anywhere — they come out of the
// model when it is run with these parameters, so the numbers on the monitor and the mechanism
// panel's explanation can never disagree with each other.

import { NORMAL } from './config';
import type { DrugId, PatientParams } from './types';

/** The channels the focused display leaves out, which a case can ask for by name. */
export type MonitorChannel = 'wedge' | 'pvr' | 'svo2' | 'coupling';

export interface ScenarioStage {
  /** Minutes into the scenario at which this change happens. */
  atMinute: number;
  label: string;
  /** What changes in the patient. */
  patch: Partial<PatientParams>;
  message: string;
}

export interface Scenario {
  id: string;
  title: string;
  oneLine: string;
  presentation: string[];
  /** Examination and context: what you would be told at the bedside. */
  bedside: string[];
  params: PatientParams;
  /** The haemodynamic problem, revealed in the debrief rather than up front. */
  problem: string;
  /** The drugs this scenario is built to make you think about. */
  explore: DrugId[];
  /**
   * Monitor channels this case's own experiments ask the learner to read, beyond the eight the
   * focused display always shows. The focused default is a deliberate choice — the expertise
   * reversal effect, argued in ui/display.ts — but a case that says "read the wedge against the
   * central venous pressure" and then hides the wedge is simply broken, so the channels it teaches
   * are shown while it is open, without touching the reader's own setting. A test checks this list
   * against what the prose actually mentions, so it cannot fall behind the text.
   */
  teaches?: readonly MonitorChannel[];
  /** Things worth trying, phrased as experiments rather than answers. */
  experiments: string[];
  /** The physiological points the debrief should land. */
  debrief: string[];
  /** Optional later deterioration or improvement. */
  stages?: ScenarioStage[];
  /** Reference keys from content/refs.ts. */
  refs: string[];
  /**
   * What you are titrating to in this patient, and why. Targets belong to the case, not to the
   * monitor: 65 mmHg in septic shock and a higher pressure in right ventricular failure are both
   * right, for different reasons, and a monitor that carried one number could only be wrong about
   * the other.
   */
  targets: {
    map?: number;
    cardiacIndex?: number;
    svo2?: number;
    /** One or two sentences a learner can disagree with. */
    rationale: string;
  };
}

const base = (over: Partial<PatientParams>): PatientParams => ({ ...NORMAL, ...over });

export const SCENARIOS: Scenario[] = [
  {
    id: 'septic',
    title: 'Septic shock',
    oneLine: 'A warm, vasodilated patient with a high cardiac output and a low blood pressure.',
    presentation: [
      'A 64-year-old man is admitted with three days of cough, fever and increasing confusion. A chest radiograph shows right lower lobe consolidation.',
      'He has had 30 mL/kg of balanced crystalloid. He remains hypotensive. Antibiotics are running.',
    ],
    bedside: [
      'Warm peripheries, capillary refill 2 s at the fingertip and 4 s at the knee',
      'Temperature 38.9 °C, respiratory rate 28, confused but rousable',
      'Urine output 15 mL/h over the last two hours',
      'Echocardiography: hyperdynamic left ventricle, no regional wall motion abnormality',
    ],
    params: base({
      arterialTone: 0.46,
      venousCapacitance: 1.2,
      bloodVolumeL: 5.1,
      intrinsicHeartRate: 90,
      vo2: 330,
      lactateProduction: 2.4,
      lactateClearance: 0.7,
      lvContractility: 2.1,
      haemoglobin: 105,
      sao2: 0.94,
    }),
    problem:
      'Vasoplegia with a preserved — in fact raised — cardiac output, together with the relative hypovolaemia that venodilation produces. The problem is resistance, not flow.',
    explore: ['norepinephrine', 'vasopressin', 'epinephrine', 'phenylephrine'],
    teaches: ['svo2'],
    experiments: [
      'Start norepinephrine and watch SVR, then watch what happens to CVP and stroke volume. Why does preload rise when you have only given a vasoconstrictor?',
      'Add vasopressin at 0.03 units/min on top of norepinephrine. How much norepinephrine does it let you come down by?',
      'Swap to epinephrine alone at an equivalent pressor dose. Watch the heart rate and the lactate.',
      'Try phenylephrine instead, and watch the cardiac output and the mixed venous saturation the whole way up. At a low dose in this preload-responsive patient both improve, which is not the answer the cardiogenic case gives: the output peaks around 50 to 60 mcg/min, up from 6.19 to 6.50 L/min, and the saturation with it. The window is narrow. By 200 mcg/min the pressure is still climbing and the output has given almost all of that gain back, down to 6.28, and it keeps falling from there. Pure α₁ is not always the wrong drug — it depends where the ventricle is sitting on its curve, and how far up you push it.',
    ],
    debrief: [
      'The cardiac output was never the problem. The flow is already high, the mixed venous saturation is adequate, and what is low is the resistance; an inotrope does not treat a resistance.',
      'Run dobutamine here anyway and watch what it does to the argument. The mean pressure climbs from 58 to 69 mmHg, past this case’s own 65 target, and a learner reading pressure alone would call that success. It is not the model flattering the drug: the human studies find dobutamine leaves systemic vascular resistance about where it was and the blood pressure not significantly changed, so a rise is the right direction. The objection is the one this case keeps making. The flow was never low, the mixed venous saturation was never low, and an arterial tone that has collapsed is not something an inotrope was ever going to put back. Reaching a pressure target is not the same as having treated the thing that was wrong. Milrinone, whose vasodilatation really is large enough to decide a blood pressure, is the drug that behaves differently here: run it and the pressure comes down a little rather than going up, because this ventricle has no extra flow to find.',
      'Norepinephrine does two things here, not one. α₁ receptors on arterioles raise systemic vascular resistance, and α₁ receptors on venules and the splanchnic capacitance beds shift blood from the unstressed to the stressed compartment. Mean systemic filling pressure rises, venous return rises, and so stroke volume often rises as well (Persichini 2012; Monnet 2011; Hamzaoui 2010).',
      'Epinephrine raises lactate through β₂-mediated stimulation of the skeletal-muscle Na⁺/K⁺-ATPase and aerobic glycolysis, not necessarily through worsening perfusion (Levy 2005). A rising lactate on epinephrine is therefore harder to interpret than a rising lactate on norepinephrine.',
      'The 2026 Surviving Sepsis Campaign guidelines recommend norepinephrine first line (strong recommendation), suggest adding vasopressin as norepinephrine doses escalate, and suggest adding epinephrine if the pressure is still inadequate. No Surviving Sepsis Campaign recommendation supports phenylephrine, which is why it appears in this case as an experiment rather than an option.',
    ],
    stages: [
      {
        atMinute: 20,
        label: 'Septic cardiomyopathy declares itself',
        patch: { lvContractility: 1.1, lvStiffness: 1.2 },
        message:
          'A repeat echocardiogram now shows a globally hypokinetic, dilated left ventricle. The same vasopressor dose is producing a lower cardiac output than it was twenty minutes ago.',
      },
    ],
    targets: {
      map: 65,
      rationale:
        'A mean arterial pressure of 65 mmHg is the starting target in the Surviving Sepsis Campaign recommendations. It is a starting point, not a law: the 65 trial found permissive hypotension in older patients was not worse, and a chronically hypertensive patient may need more pressure to make urine. Mixed venous saturation and lactate tell you whether the pressure you reached bought any perfusion.',
    },
    refs: ['ssc2026', 'debacker2010', 'russell2008', 'gordon2016', 'levy2005', 'persichini2012', 'monnet2011'],
  },

  {
    id: 'cardiogenic',
    title: 'Cardiogenic shock',
    oneLine: 'A cold, congested patient in whom raising the blood pressure and raising the flow are different jobs.',
    presentation: [
      'A 71-year-old woman presents 14 hours after the onset of chest pain with an anterior ST-elevation myocardial infarction. The left anterior descending artery has been stented.',
      'She is cold, oliguric and breathless, with crackles to both mid-zones.',
    ],
    bedside: [
      'Cool, mottled knees; capillary refill 5 s',
      'Jugular venous pressure raised to the angle of the jaw',
      'Echocardiography: akinetic anterior wall and apex, visually severe left ventricular impairment, mitral regurgitation',
      'A pulmonary artery catheter is in place',
    ],
    params: base({
      lvContractility: 0.9,
      lvStiffness: 1.2,
      arterialTone: 1.05,
      bloodVolumeL: 6.1,
      intrinsicHeartRate: 92,
      rvContractility: 0.36,
      vo2: 250,
      lactateClearance: 0.75,
      haemoglobin: 120,
      sao2: 0.93,
    }),
    problem:
      'A low cardiac output with high filling pressures and compensatory vasoconstriction. Mean arterial pressure is being held up by a resistance the ventricle cannot afford.',
    explore: ['norepinephrine', 'dobutamine', 'milrinone', 'phenylephrine'],
    teaches: ['wedge', 'svo2', 'coupling'],
    experiments: [
      'Look at the ventriculo-arterial coupling ratio before you do anything. Ea/Ees above about 1.5 means the ventricle is badly matched to its load.',
      'Give phenylephrine. The MAP rises. Watch the cardiac output, the wedge pressure and the mixed venous saturation at the same time.',
      'Give dobutamine instead and watch the wedge pressure fall as the ventricle empties better.',
      'Compare dobutamine with milrinone at matched increases in cardiac output. Which costs you more blood pressure, and which takes longer to arrive?',
      'Now combine norepinephrine with dobutamine. What does each one contribute?',
      'Try furosemide on the congested lung before you have done anything about the output, and then again after an inotrope has restored a perfusing pressure. The dose is the same both times; the kidney is not.',
    ],
    debrief: [
      'Mean arterial pressure and cardiac output are not the same objective and can move in opposite directions. In a ventricle with a low end-systolic elastance, stroke volume is governed by Ees/(Ees + Ea): raising arterial elastance takes a larger fraction of stroke volume away from a weak ventricle than from a strong one.',
      'That is why pure α₁ stimulation is a poor choice here. Phenylephrine raises the pressure the monitor shows while reducing the flow that the pressure exists to generate.',
      'Norepinephrine is not phenylephrine, and this model will not let you treat them as the same drug. Escalate norepinephrine here and the cardiac output rises rather than falls, because norepinephrine carries β₁ activity and because a higher diastolic pressure perfuses an ischaemic ventricle better. Its cost shows up elsewhere: watch the wedge pressure and the lung water while you do it. Both climb the whole way — the wedge from 25 to about 31 mmHg, the lung water from 272 to 586 mL — and the flooded lung is the price a pressure-only reading of the monitor misses. Watch the arterial saturation too, but for the opposite reason: it falls about two points as the lung first wets, then climbs most of the way back while the lung goes on filling, because the rising output raises the saturation of the blood being shunted past it. A saturation that has returned to where it started is not a lung that has dried out.',
      'Dobutamine and milrinone both raise cardiac output and lower filling pressures, by different routes to the same cAMP. Milrinone bypasses the β receptor entirely, which matters in a chronically β-blocked or desensitised heart, but it is eliminated by the kidney, has a half-life of hours rather than minutes, and vasodilates more.',
      'DOREMI randomised 192 patients with cardiogenic shock to milrinone or dobutamine and found no difference in the primary composite outcome. The honest summary is that the choice between them is not settled by outcome data.',
      'The 2026 Surviving Sepsis Campaign guidelines say explicitly that the data were insufficient to recommend dobutamine over milrinone or the reverse — the same conclusion from a different panel.',
    ],
    targets: {
      map: 65,
      cardiacIndex: 2.2,
      rationale:
        'Two targets, because pressure and flow are different objectives here and can move in opposite directions. Enough pressure to perfuse the coronaries, and enough index to perfuse everything else. If you are meeting the pressure target while the index and the mixed venous saturation fall, you are treating the monitor.',
    },
    refs: ['mathew2021', 'levy2018', 'leopold2018', 'ssc2026', 'sunagawa1983', 'suga1974'],
  },

  {
    id: 'rvfailure',
    title: 'Acute right ventricular failure',
    oneLine: 'A high central venous pressure, an empty left heart, and a ventricle that cannot be treated like the left one.',
    presentation: [
      'A 58-year-old man collapses on the ward four days after a hemiarthroplasty. CT pulmonary angiography shows bilateral central pulmonary emboli.',
      'He is hypotensive and tachycardic with clear lung fields and a raised jugular venous pressure.',
    ],
    bedside: [
      'Jugular venous pressure visible at the earlobe; cool peripheries',
      'Clear chest on auscultation, SpO₂ 90% on 60% oxygen',
      'Echocardiography: dilated, poorly contracting right ventricle, septal flattening, small and underfilled left ventricle, tricuspid regurgitation',
      'A fluid bolus was given before the scan and he got worse',
    ],
    params: base({
      rvContractility: 0.22,
      pulmonaryTone: 3.0,
      bloodVolumeL: 6.3,
      intrinsicHeartRate: 95,
      lvContractility: 2.1,
      vo2: 280,
      sao2: 0.9,
      lactateClearance: 0.8,
    }),
    problem:
      'Right ventricular output is the limiting step in the circuit. The left ventricle is not failing: it is empty, because nothing is being delivered to it.',
    explore: ['norepinephrine', 'vasopressin', 'dobutamine', 'milrinone'],
    teaches: ['pvr', 'wedge'],
    experiments: [
      'Compare the central venous pressure with the wedge pressure. A high CVP and a low wedge is the signature of this problem and nothing else.',
      'Add volume in the physiology laboratory by raising blood volume. Does the cardiac output improve, or does the CVP simply rise?',
      'Start norepinephrine and watch both the systemic pressure and the pulmonary pressure. Coronary perfusion of the right ventricle depends on the systemic pressure it is being perfused at.',
      'Try milrinone and watch the pulmonary vascular resistance specifically: it falls from about 384 to 331 dyn·s·cm⁻⁵ across the dose range, and the right ventricle ejects better against it. Its systemic vasodilation is real too — the systemic resistance falls from about 1386 to 1231 — and yet the blood pressure edges up rather than down, because this ventricle has so much to gain that the output rises further than the resistance drops. That is worth doing twice. Run the same drug on the healthy patient in the sandbox, or on the septic one, and the pressure falls instead: a ventricle with reserve has little extra flow to find, so all that is left is the dilation. The drug has not changed. Where the ventricle was sitting has.',
      'Try vasopressin and compare its effect on PVR with its effect on SVR.',
    ],
    debrief: [
      'Filling a failing right ventricle usually makes it worse. Further distension raises wall tension, worsens tricuspid regurgitation and, through the shared septum, impairs left ventricular filling. This model does not take it as far as harm: add volume here and the central venous pressure climbs several times faster, in proportion, than the cardiac output does, so what you see is the futility of filling rather than the deterioration.',
      'The right ventricle is a thin-walled chamber built for a low-resistance circuit. It tolerates a rise in afterload badly, so lowering pulmonary vascular resistance is a direct inotropic intervention for it.',
      'Milrinone lowers pulmonary vascular resistance proportionally more than systemic — PDE-3 inhibition is a relatively strong pulmonary vasodilator — but it lowers both, so the systemic hypotension that follows can undo the gain.',
      'Vasopressin raises systemic resistance with much less effect on the human pulmonary artery than on systemic arteries (Currigan 2014), which is the pharmacological argument for using it to support systemic pressure in right ventricular failure. The argument is mechanistic; there is no outcome trial behind it.',
      'Noradrenaline improved cardiac output in an experimental model of acute right ventricular afterload where volume loading did not (Ghignone 1984). Supporting the systemic pressure supports right ventricular coronary perfusion.',
    ],
    targets: {
      map: 75,
      rationale:
        'A higher pressure target than in septic shock, and for a specific reason: the right ventricle is perfused by the systemic pressure, so letting the mean arterial pressure fall towards the pulmonary pressure starves the ventricle that is already failing (Ghignone 1984). The number is a judgement, not a trial result.',
    },
    refs: ['currigan2014', 'ghignone1984', 'ssc2026'],
  },

  {
    id: 'anaphylaxis',
    title: 'Anaphylactic shock',
    oneLine: 'Distributive shock where the pressure and the flow disagree, and the drug that fixes it is the one with every receptor.',
    presentation: [
      'A 31-year-old woman collapses twenty minutes after the first dose of an intravenous antibiotic on the ward.',
      'She is flushed and wheezing, with swelling of the lips and an urticarial rash over the trunk.',
      'Intramuscular adrenaline has been given once and the team has called for help.',
    ],
    bedside: [
      'Flushed and warm peripherally, with an urticarial rash and angio-oedema of the lips',
      'Audible wheeze; saturations 88 per cent on 15 litres',
      'Pulse thready at 120-odd, blood pressure unrecordable at the wrist',
      'Jugular venous pressure not visible with the patient flat',
    ],
    params: base({
      arterialTone: 0.4,
      venousCapacitance: 1.3,
      bloodVolumeL: 4.8,
      intrinsicHeartRate: 95,
      vo2: 320,
      sao2: 0.88,
      lactateProduction: 2.2,
      lactateClearance: 0.75,
    }),
    problem:
      'Two problems at once, and they need opposite things said about them. The arterioles have let go, so the resistance is less than half of normal; and the veins have let go as well, so the volume that was generating pressure is now sitting in them doing nothing. The cardiac output is high and the patient is still shocked.',
    explore: ['epinephrine', 'norepinephrine', 'phenylephrine'],
    teaches: ['wedge'],
    experiments: [
      'Start adrenaline at 0.01 mcg/kg/min and read the resistance rather than the pressure. The mean pressure does not move at all, the cardiac output goes from about 5.5 to 5.7 L/min, and the systemic vascular resistance falls, from roughly 648 to 622. At the bottom of its range adrenaline is a vasodilator, which is the opposite of what it was reached for.',
      'Climb it and watch two things at once. By 0.08 mcg/kg/min the oxygen delivery has gone from about 912 to 1195 mL/min — and the rhythm has gone, within a minute or two, somewhere above 0.03. That is not a quirk of this patient: an adrenaline infusion in this model is arrhythmogenic in everyone, the healthy adult included. It is the cost the drug actually carries, shown rather than described.',
      'Now put up phenylephrine at 200 mcg/min and noradrenaline at 0.2 mcg/kg/min in turn, and compare them at the pressure rather than the dose. Phenylephrine reaches a mean pressure of about 82 and delivers roughly 1053 mL/min of oxygen; noradrenaline reaches 77 — five mmHg less — and delivers about 1161. The better-looking number is the worse patient.',
      'Look at what phenylephrine did to the right side while it was doing that. The central venous pressure goes from about 1.3 to 5.6, the wedge from 3 to 10, and the right ventricular end-diastolic volume from 83 to 134 mL. It bought the pressure by loading a ventricle nobody was worried about.',
      'Watch the central venous pressure throughout. It starts near 1 mmHg, which is what an empty venous system looks like, and every vasoconstrictor here raises it by squeezing blood out of the veins rather than by adding any.',
    ],
    debrief: [
      'The resistance is the headline and the capacitance is the reason it does not respond to a pressor alone. Mean systemic filling pressure is what drives venous return, and in this patient the blood is in the veins at a pressure too low to push it anywhere. That is why fluid matters here and why a drug that constricts veins as well as arterioles does better than one that only constricts arterioles.',
      'Adrenaline is the drug for this because it is the drug with every receptor, and the simulator shows two of the three. α₁ restores the resistance, β₁ adds the output. The third — β₂ bronchodilation — is the one that is doing the most for the patient in front of you, and this model has no airway, so it cannot show it at all. Read the wheeze on the page and not on the screen.',
      'The β₂ limb does appear, but in the vessels, and it is why low-dose adrenaline lowers the resistance before it raises it. A dose of adrenaline cannot be discussed without saying which dose, and in anaphylaxis the answer is that you keep going.',
      'Compare the drugs at the same mean arterial pressure rather than at the same dose. Phenylephrine wins the monitor and loses the patient: a higher pressure than noradrenaline, about ten per cent less oxygen delivered, and a right ventricle it has filled on the way.',
      'The arrhythmia this case will show you is real and is also a limit of the model. Adrenaline is arrhythmogenic, and a simulator that let you run it without a cost would be teaching something false. But the index that fires it here depends on β₁ occupancy and heart rate and nothing else — not on potassium, not on magnesium, not on how acidotic the patient is, and not on whether the adrenaline was given as a titrated infusion or a bolus. Read it as a reminder that the drug has a price, not as a prediction that this patient will fibrillate.',
    ],
    targets: {
      map: 65,
      rationale:
        'A mean arterial pressure of 65 is a reasonable place to stop climbing, but it is the least interesting number here. What you are actually treating is an airway and a capacitance, neither of which this model shows you: the first because it has no airway, the second because the monitor has no channel for it. Watch the oxygen delivery and the central venous pressure for the second, and the patient for the first.',
    },
    refs: ['dribin2025', 'ssc2026'],
  },
  {
    id: 'embolism',
    title: 'Obstructive shock: acute pulmonary embolism',
    oneLine: 'A right ventricle meeting a resistance it has had no time to prepare for, and a left ventricle with nothing to pump.',
    presentation: [
      'A 58-year-old man, ten days after a hemicolectomy, becomes acutely breathless and collapses on standing.',
      'A CT pulmonary angiogram shows a large central clot burden with a dilated right ventricle.',
      'He is on 15 litres of oxygen and the team is discussing thrombolysis.',
    ],
    bedside: [
      'Distressed, tachypnoeic at 34, saturations 84 per cent on 15 litres',
      'Jugular venous pressure raised to the earlobe; peripheries cool',
      'Echocardiogram: dilated, poorly contracting right ventricle; small, underfilled left ventricle',
      'The right ventricle has had no time to hypertrophy, because the clot arrived this morning',
    ],
    params: base({
      pulmonaryTone: 5.8,
      rvContractility: 0.45,
      bloodVolumeL: 5.5,
      intrinsicHeartRate: 100,
      vo2: 295,
      sao2: 0.84,
      lactateProduction: 1.8,
      lactateClearance: 0.85,
    }),
    problem:
      'The obstruction is mechanical and it is fixed. Everything downstream of it is starved and everything upstream of it is congested, and no receptor in this model can dissolve a clot.',
    explore: ['norepinephrine', 'vasopressin', 'dobutamine', 'milrinone'],
    teaches: ['wedge', 'pvr', 'svo2'],
    experiments: [
      'Read the two filling pressures against each other before you do anything. The central venous pressure is about 10.5 and the wedge is about 2. That gap is the whole diagnosis: the right side is congested and the left side is empty, and they are the same circulation.',
      'Give noradrenaline and climb it to 0.5 mcg/kg/min. The mean pressure goes from about 71 to 103 and the cardiac output from 3.46 to 3.73 L/min — a third of the pressure gain, in proportion. Meanwhile the pulmonary vascular resistance goes from 742 to 1402, the central venous pressure from 10.5 to 15, and the right ventricle dilates from 146 to 169 mL. Most of that pressure was bought by loading the ventricle that is failing.',
      'Try vasopressin at 0.03 units/min and watch the pulmonary resistance specifically. The mean pressure reaches about 87 and the pulmonary vascular resistance does not move at all — 742 before and 742 after — because V₁ₐ has no pulmonary limb in this model. That is the argument for vasopressin in this patient, and it is a narrow one: it buys coronary perfusion for the right ventricle without adding to what the right ventricle is working against.',
      'Now add dobutamine at 5 mcg/kg/min. The output goes to about 4.8 L/min, the central venous pressure falls from 10.5 to 7.1, the right ventricle comes down from 146 to 135 mL, the mixed venous saturation goes from 39 to 51 per cent and the oxygen delivery from 546 to 761 mL/min. Inotropy is the only thing on this screen that moves oxygen.',
      'The experiment the simulator will not let you run is the one that works. Nothing here dissolves the clot.',
    ],
    debrief: [
      'A high central venous pressure and a low wedge, together, mean the obstruction is between them. This is the pattern that separates obstructive shock from every other kind, and it is the reason the reflex to give fluid is wrong here: the left ventricle is empty, but filling it means pushing more volume into a right ventricle that is already dilated and already pushing the septum across.',
      'The right ventricle is not failing because it is weak. It is failing because it was normal this morning and is now meeting a resistance that a chronically hypertrophied ventricle would tolerate. That is why this case looks like the right ventricular failure case on the monitor and does not behave like it: there the pulmonary tone is high and the ventricle has adapted, here it is higher and the ventricle has not.',
      'Vasopressors here are a holding measure with a specific physiological job: keep the aortic pressure above the right ventricular pressure so the right coronary artery keeps flowing. Choose one that does not raise the pulmonary resistance while it does so, which is the single clearest argument vasopressin has in this simulator.',
      'What the model cannot show you is the treatment. Thrombolysis, embolectomy and extracorporeal support act on the obstruction, and this is a model of a circulation and six infusions. Everything you can do here buys time for something that happens off the screen.',
    ],
    targets: {
      map: 70,
      cardiacIndex: 2.2,
      rationale:
        'A higher mean pressure than the septic target, and for a different reason: the right coronary artery is perfused by the gradient between the aorta and a right ventricle whose pressure is now high, so a pressure that would be adequate elsewhere starves it here. Titrate to a mean pressure that keeps that gradient open and to a cardiac index and mixed venous saturation that are rising, and do not mistake any of it for treatment.',
    },
    refs: ['escPe2019', 'hollenberg2011'],
  },
  {
    id: 'haemorrhage',
    title: 'Haemorrhagic shock',
    oneLine: 'What a vasoconstrictor can and cannot do when the problem is that there is not enough blood.',
    presentation: [
      'A 24-year-old man is brought in after a motorcycle collision. He has a tender, distended abdomen and a pelvic binder in place.',
      'He has received two units of red cells and is being prepared for theatre.',
    ],
    bedside: [
      'Pale, clammy, agitated; capillary refill 4 s',
      'Radial pulse thready, pulse pressure narrow, peripheries cold to the elbow and knee',
      'Haemoglobin 68 g/L on the point-of-care gas; base excess −9',
      'FAST scan positive for free fluid',
    ],
    params: base({
      bloodVolumeL: 3.2,
      haemoglobin: 68,
      intrinsicHeartRate: 100,
      vo2: 300,
      lactateClearance: 0.65,
      venousCapacitance: 0.92,
      arterialTone: 1.1,
      lactateProduction: 1.2,
      sao2: 0.98,
    }),
    problem:
      'A low stressed volume. Mean systemic filling pressure, and therefore venous return, is the limiting step. No receptor can replace red cells.',
    explore: ['norepinephrine', 'phenylephrine'],
    teaches: ['svo2'],
    experiments: [
      'Note how normal the blood pressure can look before the blood is replaced, and what the mixed venous saturation says about it.',
      'The MAP is already above 70 and the mixed venous saturation is 27 per cent. Start norepinephrine anyway, as the pressure-driven reflex would have you do, and watch which numbers move and by how much.',
      'Now transfuse him instead, a unit at a time, and compare the two ways of making the monitor look better: watch the oxygen delivery and the mixed venous saturation rather than the pressure. Two units take the delivery from about 417 to 598 mL/min and the saturation from 27 to 49 per cent, for a mean pressure that only reaches the mid eighties. Then watch the lactate, which is the number that settles it: it falls with the blood and rises with the vasoconstrictor, which bought the better-looking pressure of the two.',
      'Give a litre of crystalloid and watch what happens to the haemoglobin, and then to the pressure over the hour afterwards as most of the litre leaves the vessels again.',
      'Push the vasoconstrictor to 0.3 mcg/kg/min and read the two numbers side by side: the mean pressure goes past 110, and the oxygen delivery has gained less than a single unit of red cells would have bought at a pressure nearly 30 mmHg lower.',
    ],
    debrief: [
      'Blood pressure is a poor surrogate for perfusion. A young patient compensates by vasoconstricting and by raising the heart rate, so the pressure is the last thing to fall and the first thing a vasopressor can fake.',
      'A vasoconstrictor raises mean systemic filling pressure by recruiting unstressed volume, so in this preload-starved patient it genuinely does raise venous return, and with it the cardiac output and the oxygen delivery. The honest objection is not that it does nothing. It is that it works on only one of the two terms. Oxygen delivery is cardiac output times arterial oxygen content, and no receptor touches the second term: here a vasoconstrictor buys the pressure of a patient in crisis to get a fraction of the delivery that a single unit of red cells gives at a nearly normal pressure.',
      'Watch the mixed venous saturation and the lactate rather than the mean arterial pressure. They are what separates a pressure that has been restored from a circulation that has been restored.',
      'Crystalloid and blood are not interchangeable here, and the model will not let them be. Both add volume, so both raise the filling pressure for a while; only one adds red cells, and only one stays. Give enough crystalloid and the haemoglobin falls while the pressure looks better, which is the trade the number on the screen hides.',
    ],
    targets: {
      map: 65,
      rationale:
        'A pressure target is the least useful thing on this screen in a bleeding patient. The pressure is being held up by reflex vasoconstriction and will stay near normal until a large fraction of the volume is gone. What you are actually titrating to is a lactate and a mixed venous saturation that are coming down, and the thing that moves them is blood.',
    },
    refs: ['ssc2026', 'hollenberg2011'],
  },

  {
    id: 'mixed',
    title: 'Vasodilatory shock with myocardial dysfunction',
    oneLine: 'Low resistance and a weak ventricle at the same time: the case for using two drugs rather than more of one.',
    presentation: [
      'A 68-year-old woman with known ischaemic cardiomyopathy (ejection fraction 30%) is admitted with urosepsis.',
      'She has had 20 mL/kg of crystalloid and remains hypotensive with a lactate that is not falling. A patient this far along would already be on a vasopressor; the simulator starts every case with the pumps at zero, so the numbers below are what she looks like with nothing running, and the first dose you give is the first dose she has had.',
    ],
    bedside: [
      'Cool peripheries despite a vasodilated picture on examination earlier in the day',
      'Echocardiography: dilated left ventricle, ejection fraction 25%, no new regional abnormality',
      'A pulmonary artery catheter is in place; the mixed venous saturation is low',
      'She takes bisoprolol 5 mg daily at home and had her usual dose yesterday',
    ],
    params: base({
      arterialTone: 0.65,
      venousCapacitance: 1.12,
      lvContractility: 0.85,
      lvStiffness: 1.15,
      rvContractility: 0.45,
      bloodVolumeL: 5.3,
      intrinsicHeartRate: 84,
      vo2: 310,
      lactateProduction: 1.6,
      lactateClearance: 0.7,
      haemoglobin: 98,
      sao2: 0.93,
      baroreflexGain: 0.5,
    }),
    problem:
      'Two problems at once. The resistance is too low for the pressure and the ventricle is too weak for the flow, and a single drug cannot be titrated to both.',
    explore: ['norepinephrine', 'dobutamine', 'milrinone', 'epinephrine', 'vasopressin'],
    teaches: ['svo2'],
    experiments: [
      'Push norepinephrine alone up towards 0.6 mcg/kg/min. Watch the MAP reach target and the mixed venous saturation stay low, or fall.',
      'Come back down and add dobutamine. Watch cardiac output and SvO₂ move while the MAP is held by the norepinephrine.',
      'Try epinephrine alone as a single agent doing both jobs, and judge the cost in heart rate, arrhythmia risk and lactate.',
      'She is on bisoprolol, and the model is not: it has no β-blockade and no receptor downregulation, so run the comparison here and dobutamine wins on flow because its β₁ receptors are all working. The reason to reach for milrinone in a β-blocked patient — PDE-3 inhibition raises the same cAMP without needing the receptor — is on the milrinone page, and is one of the things this simulator cannot show you.',
    ],
    debrief: [
      'The two abnormalities need different receptors. α₁ or V₁ₐ stimulation fixes the resistance; β₁ stimulation or PDE-3 inhibition fixes the flow. Escalating a pure vasoconstrictor raises the afterload the failing ventricle must eject against, so the pressure improves and the perfusion does not.',
      'Mixed venous saturation is the variable that separates the two problems. A low SvO₂ with an adequate MAP says the flow is inadequate, whatever the pressure is doing.',
      'This is the physiology behind the 2026 Surviving Sepsis Campaign suggestion that inotropes in septic shock with cardiac dysfunction be used in addition to, and not instead of, vasopressors.',
      'β-blockade shifts the argument towards milrinone, whose site of action is downstream of the β receptor. That is a mechanistic argument; the trials have not tested it.',
      'Epinephrine can do both jobs with one drug, which is why the guidelines allow it as a single agent. The price is tachycardia, arrhythmia risk, a raised myocardial oxygen demand and a lactate that becomes hard to interpret.',
    ],
    targets: {
      map: 65,
      svo2: 65,
      rationale:
        'The pressure target is easy to hit here and tells you almost nothing. The mixed venous saturation is the one that distinguishes a patient whose perfusion improved from a patient whose monitor improved.',
    },
    refs: ['ssc2026', 'annane2007', 'myburgh2008', 'mathew2021', 'levy2005'],
  },
];

export const scenarioById = new Map(SCENARIOS.map((s) => [s.id, s]));
