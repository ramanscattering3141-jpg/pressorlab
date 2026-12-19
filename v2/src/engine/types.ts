// Types shared by the circulation model, the drug model and the simulation loop.
// The engine knows nothing about the interface: it takes a patient, a set of infusions expressed as
// delivered doses, and returns haemodynamics.

/** The six receptor-level actions the drug model works through. */
export type Receptor = 'a1' | 'a2' | 'b1' | 'b2' | 'v1' | 'pde3';

export const RECEPTORS: Receptor[] = ['a1', 'a2', 'b1', 'b2', 'v1', 'pde3'];

export const RECEPTOR_LABEL: Record<Receptor, string> = {
  a1: 'α₁',
  a2: 'α₂',
  b1: 'β₁',
  b2: 'β₂',
  v1: 'V₁ₐ',
  pde3: 'PDE-3',
};

export type DrugId = 'norepinephrine' | 'epinephrine' | 'dobutamine' | 'milrinone' | 'vasopressin' | 'phenylephrine';

export const DRUG_IDS: DrugId[] = [
  'norepinephrine',
  'epinephrine',
  'dobutamine',
  'milrinone',
  'vasopressin',
  'phenylephrine',
];

/** Dose units. The engine always works in the drug's own `doseUnit`. */
export type DoseUnit = 'mcg/kg/min' | 'mcg/min' | 'units/min';

/**
 * The patient's own cardiovascular properties, before any drug.
 * These are the sliders of the physiology laboratory; a scenario is a set of values for them.
 */
export interface PatientParams {
  weightKg: number;
  /** Total circulating blood volume, litres. ~70 mL/kg in a healthy adult. */
  bloodVolumeL: number;
  /**
   * Unstressed-volume multiplier: the fraction of blood volume that fills the vessels without
   * generating pressure. Higher venous capacitance (venodilation) means more unstressed volume and
   * therefore a lower mean systemic filling pressure at the same blood volume.
   * 1.0 = reference; > 1 = venodilated (sepsis, anaesthesia); < 1 = venoconstricted.
   */
  venousCapacitance: number;
  /** End-systolic elastance of the left ventricle, mmHg/mL. Contractility. */
  lvContractility: number;
  /** End-systolic elastance of the right ventricle, mmHg/mL. */
  rvContractility: number;
  /** Passive LV stiffness multiplier (diastolic function). 1 = normal, > 1 = stiff. */
  lvStiffness: number;
  /** Systemic arteriolar tone multiplier. 1 = reference SVR; < 1 = vasoplegia. */
  arterialTone: number;
  /** Pulmonary arteriolar tone multiplier. 1 = reference PVR. */
  pulmonaryTone: number;
  /** Intrinsic sinus rate, beats/min, before reflexes and drugs. */
  intrinsicHeartRate: number;
  /** Strength of the arterial baroreflex. 0 = abolished (e.g. deep sedation, autonomic failure). */
  baroreflexGain: number;
  /** Whole-body oxygen consumption, mL/min. Raised in sepsis, agitation, fever. */
  vo2: number;
  /** Haemoglobin, g/L. Determines arterial oxygen content with SaO₂. */
  haemoglobin: number;
  /** Arterial oxygen saturation, fraction (0–1). */
  sao2: number;
  /** Non-hypoxic lactate production (e.g. sepsis), mmol/min. */
  lactateProduction: number;
  /** Lactate clearance multiplier: 1 = normal liver/kidney clearance. */
  lactateClearance: number;
  /** Creatinine clearance, mL/min: scales renal elimination of milrinone. */
  creatinineClearance: number;
}

/** What one infusion is doing, in the drug's own dose unit. */
export interface Infusion {
  on: boolean;
  /** Delivered dose in the drug's `doseUnit`. */
  dose: number;
}

/** The slowly-changing state the simulation integrates. */
export interface SimState {
  /** Seconds of simulated time since reset. */
  t: number;
  /** Effect-site "concentration" per drug, in the drug's own dose units (see pharmacology.ts). */
  effect: Record<DrugId, number>;
  /** Plasma compartment, same units; drives the effect site. */
  plasma: Record<DrugId, number>;
  /** Stressed volume held in the systemic compartment, mL. */
  systemicVolume: number;
  /** Stressed volume held in the pulmonary compartment, mL. */
  pulmonaryVolume: number;
  /** Baroreflex output, −1 … +1. Positive = sympathetic outflow above baseline. */
  reflex: number;
  /** Arterial lactate, mmol/L. */
  lactate: number;
  /** Phase of the cardiac cycle, 0–1, used only to draw the arterial waveform. */
  cyclePhase: number;
  /** Cumulative drug exposure, dose·minutes, for the ischaemia warnings. */
  exposure: Record<DrugId, number>;
  /**
   * Extravascular lung water above normal, mL. Filtration out of the pulmonary capillaries when
   * the filling pressure is high, less whatever the lymphatics can carry away. It is the model's
   * memory of congestion: it builds over minutes and clears over much longer, which is why
   * unloading a congested ventricle does not immediately restore the saturation.
   */
  lungWater: number;
  /**
   * Contractility multipliers from myocardial oxygen balance, one per ventricle. 1 = fully
   * supplied. They move over minutes, so a ventricle that has been starved stays depressed for a
   * while after the pressure is restored.
   */
  lvPerfusion: number;
  rvPerfusion: number;
  /**
   * Volume the timed actions have added to or taken out of the circulation since reset, mL.
   * The patient's own `bloodVolumeL` is what they started with; this is what has happened since.
   */
  volumeDeltaMl: number;
  /** Crystalloid still inside the vessels, and the cumulative amount given, mL. */
  crystalloidIvMl: number;
  crystalloidGivenMl: number;
  /** Transfused red cell volume, mL. It dilutes with everything else but it carries oxygen. */
  redCellMl: number;
  /** Fluid, blood and diuretic that are still running or still working. */
  actions: TimedAction[];
  /** The rhythm the patient is in. Changed by the model, never set from outside. */
  rhythm: Rhythm;
  /** Seconds the arrhythmia index has been above the fibrillation threshold without a break. */
  rhythmHold: number;
  /** Seconds the ischaemia index has been above each threshold. */
  digitalHold: number;
  mesentericHold: number;
  /**
   * How ischaemic the gut is, 0–1. It rises once the threshold has been held and falls very
   * slowly afterwards, which is what separates a consequence from a risk.
   */
  gutIschaemia: number;
  /** Things that have happened to this patient, oldest first. */
  events: SimEvent[];
}

export type Rhythm = 'sinus' | 'ectopy' | 'fibrillation';

export type EventKind = 'rhythm' | 'ischaemia' | 'congestion';

export interface SimEvent {
  id: number;
  /** Simulated time it happened, seconds. */
  t: number;
  kind: EventKind;
  /** What happened, in the patient's terms. */
  text: string;
  /** What it costs, so the interface never has to invent one. */
  consequence: string;
}

/** What can be given other than through a pump. */
export type ActionKind = 'crystalloid' | 'blood' | 'diuretic';

export interface TimedAction {
  id: number;
  kind: ActionKind;
  /** Fluid and blood: what is left to go in, mL, and how fast it is going, mL/min. */
  remainingMl: number;
  mlPerMin: number;
  /** Diuretic: the dose in mg and the simulated time it was given. */
  doseMg: number;
  givenAtT: number;
}

/** Everything the monitor and the explanation panel read. */
export interface Haemodynamics {
  /** Left ventricular oxygen supply/demand, 1 = the healthy adult's ratio. */
  lvSupplyDemand: number;
  /** Right ventricular oxygen supply/demand, 1 = the healthy adult's ratio. */
  rvSupplyDemand: number;
  /** Fraction of pulmonary blood flow passing unoxygenated alveoli, 0–1. */
  shunt: number;
  /** Arterial saturation after that shunt, 0–1. The monitor shows this, not the patient's set value. */
  sao2: number;
  heartRate: number;
  strokeVolume: number;
  cardiacOutput: number;
  map: number;
  systolic: number;
  diastolic: number;
  /** Systemic vascular resistance, dyn·s·cm⁻⁵. */
  svr: number;
  /** Pulmonary vascular resistance, dyn·s·cm⁻⁵. */
  pvr: number;
  /** Central venous pressure = right atrial pressure, mmHg. */
  cvp: number;
  /** Mean systemic filling pressure, mmHg. */
  pmsf: number;
  /** Pulmonary artery occlusion ("wedge") pressure ≈ left atrial pressure, mmHg. */
  wedge: number;
  /** Mean pulmonary artery pressure, mmHg. */
  mpap: number;
  /** LV end-diastolic volume, mL. */
  lvEdv: number;
  /** RV end-diastolic volume, mL. */
  rvEdv: number;
  /** RV stroke volume, mL (differs from LV transiently). */
  rvStrokeVolume: number;
  /** Arterial elastance seen by the LV, mmHg/mL. */
  arterialElastance: number;
  /** Ventriculo-arterial coupling ratio Ea/Ees. */
  coupling: number;
  /** Oxygen delivery, mL/min. */
  do2: number;
  /** Mixed venous saturation, fraction. */
  svo2: number;
  /** Oxygen consumption that delivery could not meet, mL/min. Zero unless perfusion is critical. */
  oxygenDebt: number;
  lactate: number;
  /** Rate–pressure product, a surrogate for myocardial oxygen demand. */
  ratePressureProduct: number;
  /** LV stroke work, mL·mmHg. */
  strokeWork: number;
}

/** Aggregate receptor activation, 0–1 per receptor, summed over the drugs on board. */
export type ReceptorActivity = Record<Receptor, number>;
