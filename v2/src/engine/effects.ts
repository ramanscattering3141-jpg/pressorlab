// How receptor activation becomes physiology.
//
// This is the only place where a drug touches the circulation, and it touches it through receptors
// alone: nothing here knows which drug is running. A drug that raises blood pressure does so because
// its receptor profile raises arteriolar tone or recruits venous volume, never because it has been
// given a blood-pressure effect of its own.
//
// The coefficients are gains, not measurements. They set how far each receptor can move each
// property between no occupancy and full occupancy, and were chosen so that the clinical dose ranges
// in pharmacology.ts produce changes of the size reported in human haemodynamic studies. They are
// listed in COUPLING so the interface can show them and so they can be argued with.

import type { ReceptorActivity } from './types';

export interface CouplingTerm {
  /** Receptor → gain. A negative gain opposes the property. */
  gains: Partial<Record<keyof ReceptorActivity, number>>;
  label: string;
  note: string;
}

export const COUPLING: Record<string, CouplingTerm> = {
  arterialTone: {
    gains: { a1: 1.4, a2: 0.45, v1: 1.5, b2: -0.5, pde3: -0.55 },
    label: 'Arteriolar tone',
    note: 'α₁ and V₁ₐ contract arteriolar smooth muscle, β₂ and PDE-3 inhibition relax it. V₁ₐ is given a slightly larger gain than α₁ because vasopressin raises resistance without any opposing β effect. The β₂ gain was questioned in version 2 because dobutamine, with these gains and its own receptor profile, is a net direct vasoconstrictor: at 20 mcg/kg/min it occupies about 16 per cent of α₁ and 29 per cent of β₂, which with the baroreflex switched off raises arteriolar tone by about 8 per cent. That turns out to be right rather than wrong. Shebuski 1987 showed β-blockade makes racemic dobutamine a stronger vasoconstrictor, so the α₁ limb is real and is normally masked; Chamberlain 1980 found no alteration in systemic vascular resistance on dobutamine up to 10 mcg/kg/min in people, and Magnani 1977 found blood pressure not significantly changed while cardiac output rose at every dose. A drug whose measured effect on resistance is nil is not well represented by a large dilatory gain. The gain was therefore left alone and the pages that had called the behaviour a modelling defect were corrected instead.',
  },
  venousTone: {
    gains: { a1: 1.0, a2: 0.3, v1: 0.6, b2: -0.18, pde3: -0.28 },
    label: 'Venous tone',
    note: 'Venoconstriction shifts blood from the unstressed to the stressed compartment, raising mean systemic filling pressure and venous return. This is how norepinephrine increases preload (Persichini 2012; Monnet 2011). The β₂ and PDE-3 venodilatory gains were halved in version 2: at their previous values the venodilatation stripped preload as fast as the added contractility ejected it, so dobutamine raised stroke volume by about one millilitre across a fourfold dose range, where Beregovich 1975 put 10 mcg/kg/min at a 73% rise in cardiac output with a 45% rise in stroke volume. Venodilatation by these agents is real and both still lower filling pressures; the magnitude relative to their inotropy was wrong.',
  },
  contractility: {
    gains: { b1: 1.9, pde3: 1.6 },
    label: 'Contractility (Ees)',
    note: 'Calibrated in version 2 against the published human dose-response to dobutamine at 10 mcg/kg/min, which the previous gain of 1.0 could not produce once the venodilatory limb was taking preload away. Beregovich 1975 titrated 14 patients in chronic cardiac failure through 2.5, 5 and 10 mcg/kg/min and found cardiac output rising from 3.7 to 6.4 L/min (73%) and stroke volume from 44 to 64 mL, with the wedge and central venous pressures falling. Silke 1987 gave the equivalent of 13 mcg/kg/min to patients in left ventricular failure after infarction and found cardiac index up by 0.7 L/min/m² (25%) at an unchanged wedge. At this gain the model raises cardiac index by 25% in the healthy adult and 76% in the cardiogenic-shock patient, which is the top of that published spread rather than the middle of it. The PDE-3 gain keeps milrinone a little below dobutamine as an inotrope while its vasodilatation is stronger, which is what makes it an inodilator. β₁ raises contractility through Gs–adenylyl cyclase–cAMP; PDE-3 inhibition raises the same cAMP by preventing its breakdown, which is why milrinone works in a β-blocked or desensitised heart.',
  },
  chronotropy: {
    gains: { b1: 0.42, b2: 0.12, pde3: 0.15 },
    label: 'Heart rate',
    note: 'Direct effect on the sinus node, before the baroreflex. A drug that raises blood pressure can therefore slow the heart overall even while stimulating β₁.',
  },
  lusitropy: {
    gains: { b1: 0.3, pde3: 0.55 },
    label: 'Relaxation (lusitropy)',
    note: 'Faster calcium reuptake into the sarcoplasmic reticulum lowers the filling pressure needed for a given end-diastolic volume. PDE-3 inhibition is the stronger lusitrope.',
  },
  coronaryTone: {
    gains: { a1: 0.35, a2: 0, v1: 0, b2: 0, pde3: 0 },
    label: 'Coronary arteriolar tone',
    note: 'The coronary bed has α₁ receptors of its own, and until version 2 this model did not: coronary supply was the driving pressure alone, as though a drug that raised the diastolic pressure delivered all of that gain to the myocardium. It does not. Dodd-o and Gwirtz blocked α₁ receptors inside the circumflex artery of exercising dogs and found 15 ± 7, 24 ± 9 and 35 ± 10 per cent greater coronary flow at the three hardest workloads, with the extra flow producing significant rises in both regional and global left ventricular contractile function — the constrictor tone was limiting the muscle. The gain here is 0.35, so full α₁ occupancy raises coronary resistance by about a third, which is the top of that range; Heusch reviews the mechanism. α₂ is left at zero deliberately: Bache and colleagues compared prazosin against phentolamine during exercise and found a modest α₁ role but failed to document any additional postsynaptic α₂ coronary vasoconstriction. Two honest limits. Only drugs generate receptor occupancy in this model, so the endogenous sympathetic tone that Dodd-o was blocking has no representation here and the limb fires only when an α₁ agonist is running; and the coronary bed is still a resistance and a driving pressure, not a flow.',
  },
  pulmonaryTone: {
    gains: { a1: 1.3, a2: 0.2, v1: 0, b2: -0.4, pde3: -0.9 },
    label: 'Pulmonary arteriolar tone',
    note: 'Moved in version 2 to match the study the previous numbers cited. Currigan et al. (Anesthesiology 2014;121:930-6) found that norepinephrine and phenylephrine constrict human pulmonary and radial arteries with SIMILAR potency, and that vasopressin had no significant effect on pulmonary artery. The model previously gave α₁ half its systemic pulmonary gain, where the paper says similar, and gave V₁ₐ a pulmonary gain at all, where the paper says none. α₁ is now close to its systemic gain and V₁ₐ is zero. PDE-3 inhibition remains a relatively strong pulmonary vasodilator, which is why milrinone is reached for in right ventricular failure. The consequence is that vasopressin raises systemic pressure in right ventricular failure without raising the load the right ventricle is failing against, and norepinephrine does not — which is the teaching point this coupling exists for.',
  },
};

function sum(term: CouplingTerm, r: ReceptorActivity): number {
  let s = 0;
  for (const [rec, gain] of Object.entries(term.gains)) s += (gain as number) * r[rec as keyof ReceptorActivity];
  return s;
}

/** Multipliers the circulation model applies to the patient's own properties. */
export interface DrugModifiers {
  arterialTone: number;
  /** Multiplies venous capacitance: below 1 means venoconstriction (less unstressed volume). */
  venousCapacitance: number;
  contractility: number;
  chronotropy: number;
  /** Multiplies passive stiffness: below 1 means better relaxation. */
  stiffness: number;
  pulmonaryTone: number;
  /** Multiplies coronary resistance: above 1 means less myocardial flow at the same driving pressure. */
  coronaryTone: number;
}

export function modifiers(r: ReceptorActivity): DrugModifiers {
  return {
    arterialTone: Math.max(0.25, 1 + sum(COUPLING.arterialTone, r)),
    venousCapacitance: 1 / Math.max(0.4, 1 + sum(COUPLING.venousTone, r)),
    contractility: Math.max(0.5, 1 + sum(COUPLING.contractility, r)),
    chronotropy: Math.max(0.6, 1 + sum(COUPLING.chronotropy, r)),
    stiffness: 1 / Math.max(0.6, 1 + sum(COUPLING.lusitropy, r)),
    pulmonaryTone: Math.max(0.3, 1 + sum(COUPLING.pulmonaryTone, r)),
    coronaryTone: Math.max(0.5, 1 + sum(COUPLING.coronaryTone, r)),
  };
}

/**
 * β₂ stimulation raises lactate without tissue hypoxia, by stimulating the Na⁺/K⁺-ATPase and
 * aerobic glycolysis in skeletal muscle (Levy 2005). mmol/min added to lactate production.
 *
 * The coefficient is an assumption, calibrated so that full β₂ occupancy raises steady-state
 * lactate by about 1 mmol/L in a patient whose oxygen delivery is adequate — the order of the rise
 * reported with adrenaline infusions. The individual response varies several-fold, so this
 * reproduces the direction and the rough size, not any particular patient's number.
 */
export function aerobicLactate(r: ReceptorActivity): number {
  return 2.4 * r.b2;
}

/** A relative, unitless arrhythmia-risk index driven by β₁ stimulation and by rate. */
export function arrhythmiaIndex(r: ReceptorActivity, heartRate: number): number {
  return 1.6 * r.b1 + 0.3 * r.b2 + Math.max(0, (heartRate - 100) / 60);
}

/**
 * A relative index of the risk of digital, mesenteric and myocardial ischaemia from sustained
 * vasoconstriction. Exposure is in receptor-occupancy·minutes, so it builds while a high dose runs.
 */
export function ischaemiaIndex(r: ReceptorActivity, vasoconstrictorExposureMin: number): number {
  return 1.2 * r.a1 + 1.4 * r.v1 + vasoconstrictorExposureMin / 240;
}
