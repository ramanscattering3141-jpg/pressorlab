// Every physiological constant the model uses, in one place, with where it comes from and how
// confident we are in it. The interface shows these labels, so a learner can see which numbers are
// textbook values and which are assumptions chosen to make the model behave sensibly.
//
// Certainty labels:
//   'measured'   — a value with a reasonably well-established range in human physiology.
//   'derived'    — fixed by requiring the model to reproduce a normal resting circulation.
//   'assumption' — chosen by us for model behaviour; the magnitude is not established.

import type { PatientParams } from './types';

export type Certainty = 'measured' | 'derived' | 'assumption';

export interface Documented {
  value: number;
  unit: string;
  certainty: Certainty;
  note: string;
}

const d = (value: number, unit: string, certainty: Certainty, note: string): Documented => ({
  value,
  unit,
  certainty,
  note,
});

/**
 * Fluid, blood and diuretic. These are the constants behind the timed actions: what a bag of
 * crystalloid does over the hour after it goes in, what a unit of red cells carries, and what a
 * loop diuretic does to a kidney that may or may not be perfused.
 */
export const FLUID = {
  crystalloidRetention: d(
    0.25,
    'fraction',
    'assumption',
    'The share of an infused balanced crystalloid still inside the vessels once it has finished redistributing. Volume-kinetic studies in healthy volunteers put it at roughly a fifth to a quarter, and it is higher during hypovolaemia and lower under anaesthesia; this model uses one number for every patient and every state, which is the main simplification here. Exposed as an assumption because the spread between studies is wide.',
  ),
  crystalloidTau: d(
    30,
    'min',
    'assumption',
    'Time constant of that redistribution. Chosen so that most of the transient rise in filling pressure after a 500 mL bolus has gone within about an hour, which is what makes repeated boluses in the septic case give less and less each time.',
  ),
  redCellFraction: d(
    0.6,
    'fraction',
    'measured',
    'Haematocrit of a unit of packed red cells, usually quoted between 0.55 and 0.65 depending on the additive solution. The rest of the bag is volume like any other.',
  ),
  unitVolumeMl: d(
    300,
    'mL',
    'measured',
    'Volume of one adult unit of packed red cells, commonly 280–340 mL with an additive solution.',
  ),
  haematocritPerHb: d(
    0.003,
    'fraction per g/L',
    'assumption',
    'The rule of three: haematocrit is about three times the haemoglobin in g/dL, which is 0.003 per g/L in the units this model uses. Used only to turn the patient\'s starting haemoglobin into a starting red cell volume, so that dilution by crystalloid and correction by transfusion can be computed as a ratio. It is an approximation and it breaks at the extremes.',
  ),
  diureticPeakMlPerMin: d(
    10,
    'mL/min',
    'assumption',
    'Peak urine flow produced by a 40 mg intravenous dose of a loop diuretic in a patient who responds to it and whose kidney is perfused. Picked so that the hour after the dose yields something of the order of half a litre to a litre, which is the range a ward would expect. Real responses vary enormously with renal function, previous exposure and salt balance, and none of that is modelled.',
  ),
  diureticOnsetTau: d(
    6,
    'min',
    'assumption',
    'Rise time of the effect after an intravenous dose. With diureticDecayTau it makes a difference-of-exponentials curve that peaks around twenty to thirty minutes, which is where an intravenous loop diuretic is usually said to peak.',
  ),
  diureticDecayTau: d(
    60,
    'min',
    'assumption',
    'Fall of the effect, giving an action that is largely over in about two to three hours.',
  ),
  diureticReferenceDoseMg: d(
    40,
    'mg',
    'assumption',
    'The dose that produces the peak flow above. Larger doses do more, but with diminishing returns, so the dose enters through a saturating function rather than proportionally.',
  ),
  renalPerfusionFloor: d(
    50,
    'mmHg',
    'assumption',
    'Renal perfusion pressure, mean arterial minus central venous, below which this model gives no diuresis whatever the dose. It stands in for the loss of filtration when the kidney is not perfused, and it is the reason a diuretic does nothing to the congested patient in cardiogenic shock until the pressure is dealt with. A real kidney autoregulates down to around this pressure and the threshold moves with chronic hypertension, which is not modelled.',
  ),
  renalPerfusionRef: d(
    75,
    'mmHg',
    'assumption',
    'Renal perfusion pressure at which the diuretic achieves its full effect. Between this and renalPerfusionFloor the response is scaled linearly.',
  ),
};

/**
 * Thresholds at which a risk that has been building turns into something that has happened.
 *
 * These are deliberately events, not dice. The simulation stays deterministic: a dose held long
 * enough above a threshold produces the consequence every time, so two learners comparing notes
 * are comparing the same patient. The thresholds are read off the model's own indices, which are
 * relative scales rather than probabilities, so every number here is an assumption about where on
 * those scales a consequence becomes worth showing.
 */
export const EVENTS = {
  ectopyIndex: d(
    1.4,
    'index',
    'assumption',
    'Arrhythmia index at which ventricular ectopy appears. Dobutamine at the upper end of its range and adrenaline at a moderate dose both reach it; noradrenaline at any dose in this model does not, which is the comparison it exists to make.',
  ),
  fibrillationIndex: d(
    2.1,
    'index',
    'assumption',
    'Arrhythmia index at which the model converts the patient to atrial fibrillation. Set just above where dobutamine at the top of its range reaches in an already tachycardic patient, and below where adrenaline reaches at moderate doses in the same patient, so that the two drugs separate.',
  ),
  fibrillationHoldMin: d(
    10,
    'min',
    'assumption',
    'How long the index must stay above the threshold before the rhythm changes. Long enough that a momentary excursion during a dose change converts nobody, and that a learner who notices the ectopy and backs off still has time.',
  ),
  // These three replace a single flat atrialKickLoss of 0.15. The note on that constant said the
  // loss is "largest in a stiff ventricle" and the engine then took the same fraction from
  // everyone, so the prose described a dependence the model did not have; worse, the realised loss
  // drifted slightly *downwards* as stiffness rose. 0.15 was also the bottom of its own quoted
  // range, below what is measured in normal subjects.
  atrialShareNormal: d(
    0.26,
    'fraction of ventricular filling',
    'measured',
    'Share of ventricular filling supplied by atrial contraction, and so lost when it stops, in a ventricle of normal stiffness. Prioli and colleagues built left atrial volume curves from Doppler and two-dimensional echocardiography and put the atrial pump at 26% of ventricular filling volume in normal subjects. Prioli 1998. The model applies the same share to both ventricles, scaled by left ventricular stiffness only, and does not make the rate irregular, which is the other half of what atrial fibrillation costs.',
  ),
  atrialShareStiff: d(
    0.38,
    'fraction of ventricular filling',
    'measured',
    'The same share in a ventricle that fills badly. Prioli found 38% in patients with an impaired-relaxation filling pattern: the stiffer the ventricle, the more of its filling the atrium is doing, which is why losing the atrium hurts these patients most. Prioli 1998. In their restrictive group it fell back to 19%, below even the normal subjects, because an atrium facing a ventricle that will not fill runs out of preload reserve as well. The model does not reproduce that reversal; it holds this value as a ceiling instead, which is the conservative half of the finding, and a patient stiff enough to be past the turn is one this model will treat too kindly rather than too harshly.',
  ),
  atrialShareStiffnessRef: d(
    2,
    '× normal left ventricular stiffness',
    'assumption',
    'The stiffness at which the share above is reached, after which it is held. Prioli grouped patients by filling pattern on echocardiography, not by a stiffness multiplier, so there is no measured value to put here: mapping "impaired relaxation" onto twice-normal stiffness is this laboratory\u2019s reading and nothing stronger. The two shares it interpolates between are measured; where along the stiffness axis the second one lands is not.',
  ),
  ectopyClearFraction: d(
    0.85,
    'fraction',
    'assumption',
    'Hysteresis on the ectopy threshold: the index must fall to this share of it before the ectopy is called settled. Without it an index sitting on the threshold would flicker.',
  ),
  digitalIndex: d(
    3.0,
    'index',
    'assumption',
    'Ischaemia index at which digital ischaemia becomes apparent. The index is cumulative vasoconstrictor exposure as well as current occupancy, so it is reached by a high dose held rather than by a high dose given.',
  ),
  digitalHoldMin: d(10, 'min', 'assumption', 'How long the index must stay above the digital threshold before the finding appears.'),
  mesentericIndex: d(
    6.0,
    'index',
    'assumption',
    'Ischaemia index at which the model declares mesenteric ischaemia. Reached in this model only by sustained high-dose pure vasoconstriction, which is the point it is making.',
  ),
  mesentericHoldMin: d(15, 'min', 'assumption', 'How long the index must stay above the mesenteric threshold before the gut is declared ischaemic.'),
  mesentericLactate: d(
    1.5,
    'mmol/min',
    'assumption',
    'Lactate an ischaemic gut adds to the circulation. Chosen so that the lactate rises visibly and does not come back when the vasoconstrictor is reduced, which is the difference between a risk and a consequence.',
  ),
  mesentericRecoveryMin: d(
    120,
    'min',
    'assumption',
    'How long an ischaemic gut goes on producing lactate after the vasoconstriction is relieved. Long, because it is meant to outlast the session: a gut that has been ischaemic is not fixed by turning the infusion down.',
  ),
};

/** Circulatory constants. */
export const CIRC = {
  systemicCompliance: d(
    110,
    'mL/mmHg',
    'measured',
    'Total systemic (mostly venous) compliance in an adult, of the order of 1.5–2 mL/mmHg per kg. Magder 2016.',
  ),
  pulmonaryCompliance: d(
    20,
    'mL/mmHg',
    'derived',
    'Compliance of the pulmonary vascular bed, set so that a wedge pressure of about 8 mmHg holds a normal pulmonary blood volume.',
  ),
  pulmonaryKneePressure: d(
    18,
    'mmHg',
    'assumption',
    'Left atrial pressure above which the pulmonary vascular bed stops behaving linearly. Below it the compartment takes volume at pulmonaryCompliance; above it compliance falls, so each further millilitre costs more pressure. Calibrated so that the wedge pressures the model reaches on high-dose vasoconstriction stay inside the range seen clinically instead of climbing past 40 mmHg.',
  ),
  pulmonaryStiffK: d(
    0.02,
    'per mL',
    'assumption',
    'Exponent of the stiffening limb above the knee. Chosen with pulmonaryKneePressure so that the healthy adult on 1 mcg/kg/min of norepinephrine reaches a congested but survivable wedge pressure rather than an impossible one.',
  ),
  filtrationThreshold: d(
    18,
    'mmHg',
    'assumption',
    'Left atrial pressure above which net filtration out of the pulmonary capillaries exceeds the normal lymphatic return, of the order of 18–20 mmHg at a normal plasma oncotic pressure. That range is the one conventionally taught and this laboratory has not traced it to a measurement it can read, so take it as convention rather than as checked. The threshold falls when the capillary membrane leaks, and this model has no permeability term at all: the barrier is as tight in the septic patient as in the healthy one, which is the most consequential omission in this limb and is set out for the reader in the limitations list rather than left in a comment.',
  ),
  filtrationCoefficient: d(
    1.6,
    'mL/min per mmHg',
    'assumption',
    'Net filtration per mmHg of filling pressure above the threshold. Calibrated so that a sustained wedge pressure in the high twenties floods the lung over tens of minutes rather than seconds or hours.',
  ),
  lymphMaxFlow: d(
    8,
    'mL/min',
    'measured',
    'Ceiling on pulmonary lymphatic clearance. Lung lymph flow is a fraction of a millilitre a minute at rest and rises several-fold when the lung is stressed: Brigham and colleagues measured it running at five times baseline for hours in endotoxaemic sheep, and did so with the pulmonary artery and left atrial pressures unchanged, which is also the clearest demonstration that permeability and pressure are separate routes to a wet lung. Brigham 1979. The ceiling of 8 mL/min is not their figure, nor anyone\u2019s that this laboratory has read: it is the value at which the modelled lymphatics stop keeping pace, chosen with the filtration coefficient beside it. The note here used to say this ceiling is why acute oedema happens at pressures a chronically congested patient tolerates. It is not: there is one ceiling and one threshold for every patient in this model, and no representation of the weeks of adaptation that separate the two, so that contrast is real physiology the engine does not reproduce.',
  ),
  lymphRate: d(
    0.03,
    'per min',
    'assumption',
    'First-order clearance of accumulated lung water by the lymphatics, below the ceiling above. Gives a clearance half-time of the order of twenty minutes once the filling pressure is brought down.',
  ),
  shuntHalfWater: d(
    320,
    'mL',
    'assumption',
    'Extravascular lung water at which the model produces half of its maximum shunt. Calibrated so that the wedge pressures reached in cardiogenic shock desaturate the patient visibly without the model being able to claim a precise relationship between lung water and shunt fraction, which is not established.',
  ),
  maxShunt: d(
    0.45,
    'fraction of pulmonary blood flow',
    'assumption',
    'Ceiling the model puts on shunt from alveolar flooding. Real floods can do worse; the ceiling keeps the model inside the range the rest of it was calibrated over.',
  ),
  maxRecruitableFraction: d(
    0.32,
    'fraction of unstressed volume',
    'assumption',
    'The most of the unstressed volume that venoconstriction can move into the stressed compartment, however hard the vessels are squeezed. The splanchnic reservoir is finite: an unbounded multiplier on unstressed volume let a pure vasoconstrictor recruit preload without limit, which is what made norepinephrine improve every column in cardiogenic shock. The ceiling is of the order of the splanchnic blood volume, several hundred millilitres in an adult, but the exact recruitable fraction in a human is not established.',
  ),
  recruitmentScale: d(
    0.3,
    'dimensionless',
    'assumption',
    'How quickly venous recruitment approaches its ceiling as venous tone rises. Calibrated so that ordinary doses recruit most of what is available and escalating further adds little, which is the clinical observation behind the ceiling.',
  ),
  resistanceToVenousReturn: d(
    1.4,
    'mmHg/(L/min)',
    'measured',
    'Pmsf ≈ 10 mmHg and Pra ≈ 3 mmHg at a cardiac output of 5 L/min give (10 − 3)/5 ≈ 1.4. Guyton 1955; Magder 2016.',
  ),
  unstressedFraction: d(
    0.72,
    'fraction of blood volume',
    'measured',
    'About 70% of the blood volume is unstressed at rest, so only ~30% generates mean systemic filling pressure. This constant was read by nothing until now: circulation.ts carried its own SYSTEMIC_UNSTRESSED_FRACTION of 0.72 and used that, so the sources sheet and the model page were quoting the reader a number the engine did not consult, and an hour before I found it I had added a literature citation to it, which made a decorative number look better founded than it was. The value here is now 0.72, which is what the circulation has always run on and sits comfortably inside the conventional 70 per cent, and the engine reads it from this file, so the two cannot drift apart again. Rothe\u2019s review of vascular capacitance is where the concept and the ways of measuring it are set out, and it is the place to start. Rothe 1983. Being exact about what that citation does and does not do: it is the standard reference for unstressed volume, and the particular figure of 70% has not been traced back to a specific measurement in it. Read the number as the one conventionally taught rather than as one this laboratory has checked.',
  ),
  lvV0: d(10, 'mL', 'measured', 'LV volume-axis intercept of the end-systolic pressure–volume relation.'),
  rvV0: d(15, 'mL', 'assumption', 'RV volume-axis intercept; the RV pressure–volume relation is less well characterised than the LV.'),
  lvEdpvrP0: d(
    0.36,
    'mmHg',
    'derived',
    'Scale of the exponential end-diastolic pressure–volume relation. With the exponent below it puts the normal LV at about 125 mL at a filling pressure of 8 mmHg, 145 mL at 16 mmHg and 175 mL at 40 mmHg — that is, the curve flattens, so a rising filling pressure buys less and less extra volume.',
  ),
  lvEdpvrK: d(0.0315, 'per mL', 'derived', 'Exponent of the LV end-diastolic pressure–volume relation.'),
  lvV0Diastolic: d(25, 'mL', 'derived', 'Unstressed diastolic LV volume (the volume at zero transmural filling pressure).'),
  rvEdpvrP0: d(0.3, 'mmHg', 'assumption', 'As for the LV but a more compliant chamber.'),
  rvEdpvrK: d(0.025, 'per mL', 'assumption', 'As for the LV but a more compliant chamber.'),
  rvV0Diastolic: d(30, 'mL', 'assumption', 'Unstressed diastolic RV volume.'),
  /**
   * Filling time matters: at fast rates diastole shortens, which limits end-diastolic volume. The
   * model uses a diastolic filling time constant; above about 140 beats/min filling falls away.
   */
  fillingTimeConstant: d(0.16, 's', 'derived', 'Time constant of ventricular filling; sets the heart rate above which short diastole limits end-diastolic volume.'),
  pulmonaryUnstressedMl: d(
    150,
    'mL',
    'assumption',
    'Unstressed pulmonary blood volume: the part of the pulmonary compartment that generates no pressure. It was a bare 150 in circulation.ts with a trailing comment, which is a haemodynamic value written into the engine, and the one rule this model is built on says there are not supposed to be any of those. It is fixed, so the pulmonary bed does not recruit or derecruit the way the systemic veins do, and it is not scaled by body size.',
  ),
  arterialComplianceToneFloor: d(
    0.55,
    'fraction',
    'assumption',
    'How much of arterial compliance is insensitive to vasoconstrictor tone. The rest, 1 minus this, scales with tone, so the denominator of the compliance term is this plus that times the tone, and total arterial compliance falls as the tree is constricted - which is why the same stroke volume gives a wider pulse pressure at a high resistance. The two shares used to be written as 0.55 and 0.45 side by side in circulation.ts, with nothing holding them to a sum of one. That sum is not cosmetic: it is what makes a patient at normal tone see exactly the reference compliance documented above, so changing one number without the other would quietly move every patient\u2019s pulse pressure. The second share is now derived from this one rather than stated, so the pair cannot be broken apart, and a test pins the identity at normal tone. The split itself is a fit with no source.',
  ),
  windkesselReservoir: d(
    0.55,
    'fraction',
    'assumption',
    'Shape term in the two-element Windkessel pulse: how much of the diastolic runoff is already accounted for when the next beat arrives. It sets how sharply pulse pressure widens as the time constant shortens. A fit, previously a bare number in the pulse-pressure line, carrying no provenance beyond reproducing the waveform the monitor has always drawn.',
  ),
  systolicFloor: d(
    0.16,
    'seconds',
    'assumption',
    'Floor on systolic duration: the part that does not shorten however fast the heart goes. With the per-cycle term below this gives ts = 0.16 + 0.2 \u00d7 cycle, capped at half the cycle, which is the law the engine has always used - it was simply written into circulation.ts as two bare numbers, while a documented constant called systolicFraction sat in this file putting systole at 0.35 of the cycle at 75 beats per minute and was read by nothing. At 75 the law gives 0.32 s of a 0.8 s cycle, which is 0.40, so the documented figure was both inert and wrong about the engine it claimed to describe. These two carry no provenance beyond reproducing that law: systole does shorten far less than diastole as rate rises, which is the behaviour that matters and which this shape delivers, but the coefficients themselves are a fit and are labelled as one.',
  ),
  systolicPerCycle: d(
    0.2,
    'fraction of cycle length',
    'assumption',
    'The part of systolic duration that does scale with cycle length. See the floor above for why these two exist and what they are worth.',
  ),
  ventricularInterdependence: d(
    0.55,
    'fractional rise in LV stiffness per 100 mL of RV dilation',
    'assumption',
    'The septum is shared. A distended right ventricle, within a pericardium that does not stretch acutely, shifts the septum leftwards and makes the left ventricle stiffer at any given volume. The magnitude here is an assumption; the direction is not.',
  ),
  rvDilationThreshold: d(150, 'mL', 'assumption', 'RV end-diastolic volume above which the model starts applying the septal effect.'),
  tricuspidDilationVolume: d(
    170,
    'mL',
    'assumption',
    'Right ventricular end-diastolic volume above which the tricuspid annulus is taken to have dilated enough for the valve to leak. Set above rvDilationThreshold so that the septal effect appears first and the regurgitation second, which is the order a dilating right ventricle gets into trouble in. The real relationship is with annular diameter and leaflet tethering, neither of which this model has.',
  ),
  tricuspidScaleVolume: d(
    60,
    'mL',
    'assumption',
    'How much further the ventricle must dilate for the leak to reach half its maximum. With tricuspidMaxRegurgitation it makes a saturating curve rather than a cliff.',
  ),
  tricuspidMaxRegurgitation: d(
    0.45,
    'fraction',
    'assumption',
    'The largest share of right ventricular stroke volume this model will send backwards into the right atrium. Severe functional regurgitation can exceed this; the cap keeps the solution well behaved at the extremes rather than claiming a physiological limit.',
  ),
  arterialComplianceRef: d(
    1.6,
    'mL/mmHg',
    'assumption',
    'The compliance of the Windkessel element, at normal arteriolar tone. It sets pulse pressure for a given stroke volume, and falls with age and with vasoconstriction. Do not compare it with a bedside estimate of total arterial compliance without reading the next sentence, which is why the label was taken off it. The usual bedside estimate is stroke volume divided by pulse pressure, which Chemla and colleagues validated against the area method in 31 catheterised adults and found to agree almost exactly. Asked the same question, this model answers 2.5 mL/mmHg in its healthy adult, not 1.6, and the factor drifts from about 1.4 to 1.9 as arteriolar tone rises. The direction is right and expected: some of the stroke volume runs off to the periphery during ejection rather than being stored, so the pulse is smaller than stroke volume over compliance and the ratio overestimates the element. The size of the gap, and its drift, belong to the reservoir term in the pulse rather than to anything measured. Two different quantities with one name, and only one of them is this constant. Chemla 1998.',
  ),
} as const;

/** Reflex constants. */
export const REFLEX = {
  errorScale: d(30, 'mmHg', 'assumption', 'The deviation from the set point that saturates the reflex.'),
  setpointMap: d(85, 'mmHg', 'assumption', 'Operating point of the arterial baroreflex in this model.'),
  tau: d(12, 's', 'measured', 'Time constant of the heart-rate limb of the baroreflex: seconds, not minutes.'),
  hrGain: d(
    0.3,
    'fraction of intrinsic rate per unit reflex output',
    'assumption',
    'How much the heart rate moves for a full reflex excursion. Chosen so that a 20 mmHg fall in MAP raises the rate by roughly 15–25 beats/min at normal gain.',
  ),
  vagalBlunting: d(
    3.5,
    'dimensionless',
    'assumption',
    'How much direct β stimulation blunts the reflex slowing limb. The baroreflex slows the heart through the vagus, and vagal reserve against a heart already driven hard by circulating catecholamine is small and bounded — a reflex can oppose β₁ chronotropy but it cannot beat it. Without this term the model slowed the heart as adrenaline was escalated, which is the opposite of what adrenaline does. The asymmetry is well described; this coefficient is a calibration, set so that adrenaline\u2019s heart rate stops falling with dose while reflex bradycardia on a pure α agonist is untouched.',
  ),
  toneGain: d(
    0.35,
    'fraction of arterial tone per unit reflex output',
    'assumption',
    'Reflex change in arteriolar tone.',
  ),
  venousGain: d(
    0.2,
    'fraction of venous tone per unit reflex output',
    'assumption',
    'Reflex venoconstriction, which recruits unstressed volume.',
  ),
} as const;

/**
 * Myocardial oxygen balance.
 *
 * Contractility is not a property the heart has regardless of its circumstances: it depends on
 * whether the muscle is being supplied. Supply is coronary perfusion pressure across the time the
 * coronaries are actually open; demand is roughly the rate–pressure product. When the ratio falls
 * below what the healthy adult runs at, this model derates contractility, over minutes rather than
 * instantly, because that is the timescale of demand ischaemia and stunning.
 *
 * This is the mechanism that stops a vasopressor being free in a failing ventricle, and the one the
 * right ventricular debrief has always taught (Ghignone 1984) without the learner being able to
 * watch it.
 */
export const CARD = {
  lvSupplyDemandRef: d(
    4.72,
    'mmHg·s per (beats·mmHg/min ÷ 1000)',
    'derived',
    'Left ventricular supply/demand ratio of the resting healthy adult in this model, measured from it: diastolic pressure minus left atrial pressure, times the diastolic fraction of the cycle, divided by the rate–pressure product in thousands. A test asserts the healthy adult still sits at 1.0 of this reference, so if the circulation is recalibrated this number must move with it.',
  ),
  rvSupplyDemandRef: d(
    6.38,
    'mmHg per (beats·mmHg/min ÷ 1000)',
    'derived',
    'The same ratio for the right ventricle, which is perfused throughout the cycle while its pressures are low: mean arterial pressure minus right atrial pressure, over the rate–pressure product of the pulmonary circulation. Measured from the resting healthy adult in this model.',
  ),
  referenceLvEdv: d(
    130,
    'mL',
    'derived',
    'End-diastolic volume of the resting healthy adult in this model, measured from it. It is the volume at which the wall-stress term in myocardial demand equals 1, so that the reference ratios above are unchanged by that term. If the circulation is recalibrated this number must move with it, and a test asserts the healthy adult still sits at it.',
  ),
  coronaryReserve: d(
    0.5,
    'fraction of the resting supply/demand ratio',
    'assumption',
    'How far below the healthy adult\u2019s resting supply/demand ratio a ventricle goes before contractility suffers. Coronary flow reserve is several-fold in a normal bed, so a heart working harder than at rest is not thereby ischaemic; autoregulation covers it until the reserve is spent. The value was chosen by measurement, not by argument: at 0.65 the untreated cardiogenic patient spiralled to a mean pressure of 40 mmHg with no drug given, because the derating lowers the diastolic pressure that supplies the derating. At 0.5 the loop is a guard rail rather than a routine influence — it fires in profound hypotension and in the right ventricle, and it is inert in the scenarios at their own baselines, which were calibrated without it. Read that as a limitation of the loop, not as a claim that the ratio matters only below half.',
  ),
  ischaemicExponent: d(
    0.6,
    'dimensionless',
    'assumption',
    'How steeply contractility falls as the supply/demand ratio drops below the reference. The existence of the relationship is not in doubt; its steepness in a given patient is not established, and this exponent is a calibration.',
  ),
  ischaemicFloor: d(
    0.45,
    'fraction of baseline contractility',
    'assumption',
    'The most contractility this model will take away from a ventricle through demand ischaemia. A floor keeps the model inside the range it was calibrated over; a real ischaemic arrest has no floor.',
  ),
  perfusionTau: d(
    90,
    's',
    'assumption',
    'Time constant over which contractility follows a change in myocardial oxygen balance. Demand ischaemia and its recovery take minutes, not seconds; stunning takes far longer than this model represents.',
  ),
} as const;

/** Metabolic constants. */
export const METAB = {
  hbO2Capacity: d(
    1.34,
    'mL O₂ per g Hb',
    'measured',
    'Oxygen carried by fully saturated haemoglobin, Hüfner\u2019s constant. Arterial content in this model is this and nothing else: dissolved oxygen is not represented, which costs about 1.5% of content at a normal arterial oxygen tension and more on high inspired oxygen. There is no arterial oxygen tension in the model to compute it from, and inventing one to add a 1.5% term would be a worse kind of wrong. A constant for it used to sit here unused, which made the sources sheet claim the model did something it did not. The label is earned in direction rather than in the digit: 1.39 is the figure the molecular weight predicts, and the measured factor is reliably below it. Shimizu and colleagues determined it in 31 human, 16 canine and 2 murine blood samples and found both measured and corrected values lower than 1.39, which they put down to inactive haemoglobins they could not identify; Dijkhuizen and colleagues redetermined it in human blood for the same reason. Neither paper is the source of 1.34 specifically, which is the conventional clinical rounding of that measured shortfall. Shimizu 1986; Dijkhuizen 1977.',
  ),
  maxExtraction: d(
    0.75,
    'fraction of delivered oxygen',
    'measured',
    'The highest oxygen extraction ratio the whole body can reach, used here to stop mixed venous saturation from falling below the roughly 20–25% seen in the worst low-output states. This one is genuinely measured: Ronco and colleagues found a maximal extraction ratio of 0.74 in septic and 0.80 in non-septic patients as oxygen delivery was withdrawn, so 0.75 sits inside what they report. Ronco 1993. Lactate production is driven by the critical oxygen delivery index below, not by this ceiling.',
  ),
  lactatePerO2Debt: d(
    4,
    'mmol per 100 mL O₂ debt',
    'assumption',
    'Conversion from oxygen debt to lactate production, set so that the degrees of hypoperfusion the model produces give the lactate concentrations seen clinically. Anaerobic glycolysis yields about one lactate per ATP against roughly six ATP per oxygen aerobically, so the order of magnitude is right, but real lactate kinetics in shock are not this simple — clearance falls at the same time as production rises, and adrenergic drive raises lactate without any hypoxia at all.',
  ),
  lactateClearanceRate: d(
    0.06,
    'per min',
    'derived',
    'First-order clearance giving a half-life of the order of 10–20 minutes with normal liver and kidney function. The half-life is the quantity with a basis; this rate is what produces it, so it is a derivation and was relabelled from measured once the audit asked which measurement. Tested rather than asserted: loading the patient and stopping production clears half the excess over baseline in about eleven and a half minutes, which is the fast end of that range. The patient\u2019s own clearance parameter scales this; it is not computed from the creatinine clearance, and nothing here claims the liver and kidney in the phrase are modelled separately.',
  ),
  lactateBaseline: d(1.0, 'mmol/L', 'measured', 'Normal arterial lactate.'),
  criticalDo2Index: d(
    330,
    'mL/min/m²',
    // Downgraded from 'measured' after reading the measurement. This carried the traditional
    // figure and the label that goes with it, and the traditional figure is the one Ronco set out
    // to correct.
    'assumption',
    'Oxygen delivery index below which consumption becomes supply-dependent. 300–350 mL/min/m² is the figure usually taught, and it comes from pooled group data. Ronco and colleagues measured it in individual patients as life support was withdrawn and found it much lower — 3.8 mL/min/kg in septic and 4.5 in non-septic patients, which for an 80 kg adult is nearer 170 mL/min/m² — and concluded in terms that the pooled figure is too high. They also found sepsis does not move it. This model keeps 330 because it was calibrated jointly with the lactate yield below, so that the degrees of hypoperfusion the scenarios produce give lactates that look like the ones at the bedside; moving one without the other would break that. Treat the pair as one calibration rather than as two measurements, and note that a model whose threshold is twice the measured one will call tissue supply-dependent earlier than a patient would be. Ronco 1993. The threshold is not sharp in any case: it differs between organs and between patients, and splanchnic beds become hypoperfused before the whole body does.',
  ),
  lactatePerDo2Deficit: d(
    0.04,
    'mmol/min per mL/min of deficit',
    'assumption',
    'Lactate produced per millilitre per minute of oxygen delivery below the critical threshold, set so that the degrees of hypoperfusion the model produces give the lactate concentrations seen clinically. The number is a calibration, not a measurement.',
  ),
  regionalCriticalDo2Index: d(
    500,
    'mL/min/m²',
    'assumption',
    'Oxygen delivery index below which the model treats regional beds — splanchnic first — as hypoperfused, even though whole-body delivery is still above the critical threshold. Splanchnic perfusion fails before global perfusion does, so a patient with an adequate cardiac index can still be making lactate in the gut. The existence of that gap is well described; the value here is a calibration, chosen so that the healthy adult sits at the threshold and a resuscitated septic patient moves visibly below their starting point. Version 2 added this because the patient\u2019s own illness-driven lactate production was a fixed input: a septic patient\u2019s lactate did not move however well they were resuscitated, which is the opposite of the lesson lactate clearance is used to teach.',
  ),
  regionalLactateFloor: d(
    0.35,
    'fraction of the patient\u2019s own production',
    'assumption',
    'The share of illness-driven lactate production that perfusion cannot fix: cytopathic and inflammatory production, and impaired clearance. Keeping it separate is the point — a learner should be able to see that resuscitation takes some of the lactate away and not all of it.',
  ),
  referenceCreatinineClearance: d(
    100,
    'mL/min',
    'assumption',
    'The creatinine clearance against which renal drug elimination is scaled: a normal adult. A patient at half of it eliminates the renally cleared fraction half as fast. Written as a constant in version 2; it was previously a literal inside an expression that looked like a calculation and was not. It was also labelled as measured until an audit asked which measurement, and there is none to point at: it appears exactly once in the engine, as the numerator of a ratio against the patient\u2019s own clearance, so what it really fixes is the meaning of the patient parameter rather than any quantity in a person. Published normal ranges sit somewhere around 90 to 140 mL/min and 100 is a round number inside that, but a different round number with the patients re-expressed against it would give the same model. The label now says so.',
  ),
  maxHeartRate: d(170, 'beats/min', 'assumption', 'Ceiling the model puts on sinus rate, to keep it inside the range the rest of the model was calibrated over.'),
} as const;

/** A healthy 80 kg adult: the reset state of the laboratory. */
export const NORMAL: PatientParams = {
  weightKg: 80,
  bloodVolumeL: 5.6,
  venousCapacitance: 1,
  lvContractility: 2.3,
  rvContractility: 0.65,
  lvStiffness: 1,
  arterialTone: 1,
  pulmonaryTone: 1,
  intrinsicHeartRate: 72,
  baroreflexGain: 1,
  vo2: 250,
  haemoglobin: 140,
  sao2: 0.97,
  lactateProduction: 0,
  lactateClearance: 1,
  creatinineClearance: 100,
};

/** Reference resistances at tone = 1, in mmHg/(L/min). Multiply by 80 for dyn·s·cm⁻⁵. */
export const RESISTANCE = {
  systemic: d(
    15.0,
    'mmHg/(L/min)',
    'derived',
    'A MAP of 85 mmHg, a CVP of 4 mmHg and a cardiac output of 5.4 L/min give (85 − 4)/5.4 ≈ 15, i.e. an SVR of about 1200 dyn·s·cm⁻⁵.',
  ),
  pulmonary: d(
    1.6,
    'mmHg/(L/min)',
    'derived',
    'A mean pulmonary artery pressure of 15 mmHg, a wedge of 8 mmHg and a cardiac output of 5.4 L/min give about 1.3–1.9, i.e. a PVR of 100–150 dyn·s·cm⁻⁵. The note is the arithmetic, which is what makes this a derivation rather than a measurement: the measured quantities are the pressures and the output, and this resistance is the quotient of them. It was labelled measured until the audit read the note against the label.',
  ),
} as const;

/** Convert mmHg/(L/min) (Wood units) to the dyn·s·cm⁻⁵ the monitor shows. */
export const WOOD_TO_DYN = 80;

/** Everything above, flattened, so the interface can list the model's assumptions. */
export function documentedConstants(): Array<{ group: string; key: string } & Documented> {
  const groups: Array<[string, Record<string, Documented>]> = [
    ['Circulation', CIRC as unknown as Record<string, Documented>],
    ['Reflexes', REFLEX as unknown as Record<string, Documented>],
    ['Myocardium', CARD as unknown as Record<string, Documented>],
    ['Metabolism', METAB as unknown as Record<string, Documented>],
    ['Fluid, blood and diuretic', FLUID as unknown as Record<string, Documented>],
    ['Consequence events', EVENTS as unknown as Record<string, Documented>],
    ['Resistances', RESISTANCE as unknown as Record<string, Documented>],
  ];
  const out: Array<{ group: string; key: string } & Documented> = [];
  for (const [group, obj] of groups) {
    for (const [key, v] of Object.entries(obj)) out.push({ group, key, ...v });
  }
  return out;
}
