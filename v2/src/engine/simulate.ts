// The simulation: a clock, the drug compartments, the reflexes and the integration of the two
// blood-volume compartments. Deterministic — the same inputs always give the same patient.

import { CARD, CIRC, EVENTS, FLUID, METAB, NORMAL, REFLEX } from './config';
import { pulmonaryFiltration, shuntFromLungWater, solve, type EffectiveParams, type Solution } from './circulation';
import { aerobicLactate, arrhythmiaIndex, ischaemiaIndex, modifiers, type DrugModifiers } from './effects';
import { DRUGS, receptorEffect, type Drug } from './pharmacology';
import { DRUG_IDS, RECEPTORS, type DrugId, type Infusion, type PatientParams, type ReceptorActivity, type SimEvent, type SimState, type TimedAction } from './types';

/** Fixed internal step, seconds. Small enough for the fastest process in the model (the reflexes). */
export const STEP = 0.1;

/**
 * Body surface area from weight alone (Costeff's approximation, which needs no height):
 * BSA ≈ (4W + 7)/(W + 90). Close enough for a cardiac index, and the only place height would be used.
 */
export function bsa(weightKg: number): number {
  return (4 * weightKg + 7) / (weightKg + 90);
}

export function zeroDrugRecord(): Record<DrugId, number> {
  return {
    norepinephrine: 0,
    epinephrine: 0,
    dobutamine: 0,
    milrinone: 0,
    vasopressin: 0,
    phenylephrine: 0,
  };
}

export function noInfusions(): Record<DrugId, Infusion> {
  const out = {} as Record<DrugId, Infusion>;
  for (const id of DRUG_IDS) out[id] = { on: false, dose: 0 };
  return out;
}

/** A fresh state for a patient, with the compartments already at their resting split. */
export function initialState(p: PatientParams): SimState {
  const totalMl = p.bloodVolumeL * 1000;
  return {
    t: 0,
    effect: zeroDrugRecord(),
    plasma: zeroDrugRecord(),
    systemicVolume: totalMl * 0.91,
    pulmonaryVolume: totalMl * 0.09,
    reflex: 0,
    // Start at the steady state the patient's own production and clearance imply, so a scenario
    // does not open with a lactate that is still on its way somewhere.
    lactate:
      METAB.lactateBaseline.value +
      p.lactateProduction / (0.5 * p.weightKg * METAB.lactateClearanceRate.value * Math.max(0.1, p.lactateClearance)),
    cyclePhase: 0,
    exposure: zeroDrugRecord(),
    lungWater: 0,
    lvPerfusion: 1,
    rvPerfusion: 1,
    volumeDeltaMl: 0,
    crystalloidIvMl: 0,
    crystalloidGivenMl: 0,
    redCellMl: 0,
    actions: [],
    rhythm: 'sinus',
    rhythmHold: 0,
    digitalHold: 0,
    mesentericHold: 0,
    gutIschaemia: 0,
    events: [],
  };
}

/**
 * The circulating volume now: what the patient started with, plus whatever the timed actions have
 * put in or taken out. The patient's own `bloodVolumeL` is left alone so that a reset returns them
 * to the volume their illness gave them, not to the volume somebody resuscitated them to.
 */
/**
 * How much slower, and how much higher, a drug's plasma compartment runs in this patient.
 *
 * One number does both jobs because in a one-compartment model they are the same number: the time
 * constant is volume ÷ clearance and the plateau of a constant infusion is rate ÷ clearance, so
 * whatever divides the clearance multiplies them both. At the reference clearance it is exactly 1,
 * and for a drug the kidney does not clear it is 1 at any clearance.
 */
export function renalScaling(drug: Drug, creatinineClearance: number): number {
  return (
    1 + drug.pk.renalFraction * (METAB.referenceCreatinineClearance.value / Math.max(10, creatinineClearance) - 1)
  );
}

export function totalVolumeMl(p: PatientParams, state: SimState): number {
  return Math.max(500, p.bloodVolumeL * 1000 + state.volumeDeltaMl);
}

/**
 * Haemoglobin after dilution and transfusion.
 *
 * Red cell volume and plasma volume are tracked separately in all but name: the starting red cell
 * volume comes from the starting haematocrit, transfusion adds to it, and everything that changes
 * the total volume changes the concentration. Crystalloid therefore lowers the haemoglobin without
 * removing a single red cell, which is the point.
 */
export function effectiveHaemoglobin(p: PatientParams, state: SimState): number {
  const startVolume = p.bloodVolumeL * 1000;
  const startRedCells = startVolume * p.haemoglobin * FLUID.haematocritPerHb.value;
  const redCells = startRedCells + state.redCellMl;
  const volume = totalVolumeMl(p, state);
  return (redCells / volume) / FLUID.haematocritPerHb.value;
}

/** Receptor activation summed over the drugs on board. */
export function receptorActivity(state: SimState): ReceptorActivity {
  const out = { a1: 0, a2: 0, b1: 0, b2: 0, v1: 0, pde3: 0 } as ReceptorActivity;
  for (const id of DRUG_IDS) {
    const drug = DRUGS[id];
    const level = state.effect[id];
    for (const r of RECEPTORS) {
      const e = receptorEffect(drug.receptors[r], level);
      // Two drugs at the same receptor do not simply add: occupancy saturates. Combine as
      // competing agonists on a shared pool, so two half-maximal drugs give less than a full effect.
      out[r] = out[r] + e - out[r] * e;
    }
  }
  return out;
}

/** Per-drug receptor activation, for the mechanism panel. */
export function receptorActivityByDrug(state: SimState): Record<DrugId, ReceptorActivity> {
  const out = {} as Record<DrugId, ReceptorActivity>;
  for (const id of DRUG_IDS) {
    const drug = DRUGS[id];
    const act = { a1: 0, a2: 0, b1: 0, b2: 0, v1: 0, pde3: 0 } as ReceptorActivity;
    for (const r of RECEPTORS) act[r] = receptorEffect(drug.receptors[r], state.effect[id]);
    out[id] = act;
  }
  return out;
}

/** The patient's properties after drugs and reflexes. */
export function effectiveParams(p: PatientParams, state: SimState, mods: DrugModifiers): EffectiveParams {
  // The reflex limb is asymmetric. Slowing is vagal, and vagal reserve against a heart already
  // driven by direct β stimulation is small, so the reflex can oppose that drive but not beat it.
  // Speeding up is sympathetic and is left alone. Nothing here knows which drug is running: the
  // blunting is read off how much direct chronotropic drive is present, whatever produced it.
  const vagalReserve = 1 / (1 + REFLEX.vagalBlunting.value * Math.max(0, mods.chronotropy - 1));
  const reflexHr = 1 + state.reflex * REFLEX.hrGain.value * (state.reflex < 0 ? vagalReserve : 1);
  const reflexTone = 1 + state.reflex * REFLEX.toneGain.value;
  const reflexVenous = 1 - state.reflex * REFLEX.venousGain.value;
  return {
    weightKg: p.weightKg,
    bloodVolumeMl: totalVolumeMl(p, state),
    venousCapacitance: p.venousCapacitance * mods.venousCapacitance * reflexVenous,
    lvEes: p.lvContractility * mods.contractility * state.lvPerfusion,
    rvEes: p.rvContractility * mods.contractility * state.rvPerfusion,
    lvStiffness: p.lvStiffness * mods.stiffness,
    rvStiffness: mods.stiffness,
    arterialTone: p.arterialTone * mods.arterialTone * reflexTone,
    coronaryTone: mods.coronaryTone,
    pulmonaryTone: p.pulmonaryTone * mods.pulmonaryTone,
    heartRate: Math.min(METAB.maxHeartRate.value, p.intrinsicHeartRate * mods.chronotropy * reflexHr),
    vo2: p.vo2,
    haemoglobin: effectiveHaemoglobin(p, state),
    sao2: p.sao2,
    shunt: shuntFromLungWater(state.lungWater),
    atrialKick: state.rhythm === 'fibrillation' ? 1 - atrialFillingShare(p.lvStiffness) : 1,
  };
}

export interface Frame {
  state: SimState;
  haemo: Solution;
  receptors: ReceptorActivity;
  modifiers: DrugModifiers;
  effective: EffectiveParams;
  arrhythmiaRisk: number;
  ischaemiaRisk: number;
  /** Extravascular lung water above normal, mL. */
  lungWater: number;
  /** Contractility currently available to each ventricle, as a fraction of its unstressed value. */
  lvPerfusion: number;
  rvPerfusion: number;
  /** True once lung water is producing a shunt worth naming. */
  pulmonaryOedema: boolean;
  /** True when oxygen delivery has fallen below the supply-dependent threshold. */
  oxygenDebt: boolean;
}

/** Everything the interface needs for the current instant, without advancing time. */
/**
 * The share of a beat's filling that atrial contraction supplies, and so the share lost when the
 * atrium stops contracting.
 *
 * A stiff ventricle fills less in early diastole and depends more on the atrial push at the end of
 * it, which is why atrial fibrillation is tolerated badly by exactly the patients who can least
 * afford it. Both ends of the interpolation are measured (Prioli 1998); where along the stiffness
 * axis the upper one sits is an assumption, documented as one beside the constant.
 *
 * Linear between normal stiffness and the reference, then held. The hold is deliberate and errs
 * the safe way: Prioli's restrictive patients gave back *less* than normal subjects, the atrium
 * having run out of reserve against a ventricle that would not fill, and a model that kept
 * climbing past the turn would overstate the cost in the sickest ventricle of all. Capping
 * understates it instead.
 *
 * Nothing here knows about a drug. It is a function of one patient property, so it applies to
 * every patient, in every case, including the ones added later.
 */
export function atrialFillingShare(lvStiffness: number): number {
  const normal = EVENTS.atrialShareNormal.value;
  const stiff = EVENTS.atrialShareStiff.value;
  const reference = EVENTS.atrialShareStiffnessRef.value;
  const span = Math.max(1e-6, reference - 1);
  const along = Math.min(1, Math.max(0, (lvStiffness - 1) / span));
  return normal + (stiff - normal) * along;
}

export function evaluate(p: PatientParams, state: SimState): Frame {
  const receptors = receptorActivity(state);
  const mods = modifiers(receptors);
  const eff = effectiveParams(p, state, mods);
  const haemo = solve(eff, { systemic: state.systemicVolume, pulmonary: state.pulmonaryVolume });
  haemo.lactate = state.lactate;
  const vasoExposure = state.exposure.norepinephrine * 10 + state.exposure.phenylephrine / 10 + state.exposure.vasopressin * 100;
  return {
    state,
    haemo,
    receptors,
    modifiers: mods,
    effective: eff,
    arrhythmiaRisk: arrhythmiaIndex(receptors, haemo.heartRate),
    ischaemiaRisk: ischaemiaIndex(receptors, vasoExposure),
    oxygenDebt: haemo.oxygenDebt > 1,
    lungWater: state.lungWater,
    lvPerfusion: state.lvPerfusion,
    rvPerfusion: state.rvPerfusion,
    pulmonaryOedema: haemo.shunt > 0.05,
  };
}

/**
 * Advance the simulation by one internal step. Returns a new state; the caller keeps the old one if
 * it wants to compare. `boluses` is a one-off amount added straight to the plasma compartment, used
 * for the milrinone loading dose.
 */
export function step(
  p: PatientParams,
  state: SimState,
  infusions: Record<DrugId, Infusion>,
  boluses?: Partial<Record<DrugId, number>>,
): SimState {
  const dtMin = STEP / 60;
  const next: SimState = {
    ...state,
    t: state.t + STEP,
    effect: { ...state.effect },
    plasma: { ...state.plasma },
    exposure: { ...state.exposure },
  };

  // Pharmacokinetics. The plasma compartment chases the delivered dose with the drug's own time
  // constant; the effect site then chases the plasma. Both are first order, so a change of rate
  // takes several time constants to show its full effect and the same to wash out.
  for (const id of DRUG_IDS) {
    const drug = DRUGS[id];
    const target = infusions[id].on ? infusions[id].dose : 0;
    // Renal elimination: a low creatinine clearance lengthens the plasma time constant in
    // proportion to the fraction of the drug the kidney handles.
    //
    // The factor has to reach the plateau as well as the time constant. A constant infusion into a
    // one-compartment model settles at rate × tau ÷ volume, so halving the clearance doubles the
    // concentration the same infusion arrives at; it does not merely take longer to get to the
    // same place. Scaling only tau gave the slower onset and the longer washout and none of the
    // accumulation, which is the half that matters: at true steady state a creatinine clearance of
    // 20 and of 100 produced the same effect to four figures. At the reference clearance the
    // factor is exactly 1, so no patient in any case here moves.
    const renalFactor = renalScaling(drug, p.creatinineClearance);
    const tau = drug.pk.plasmaTau * renalFactor;
    next.plasma[id] = state.plasma[id] + ((target * renalFactor - state.plasma[id]) / tau) * dtMin;
    if (boluses?.[id]) next.plasma[id] += boluses[id]!;
    next.effect[id] = state.effect[id] + (next.plasma[id] - state.effect[id]) * drug.pk.ke0 * dtMin;
    next.exposure[id] = state.exposure[id] + next.effect[id] * dtMin;
  }

  const receptors = receptorActivity(next);
  const mods = modifiers(receptors);
  const eff = effectiveParams(p, next, mods);
  const h = solve(eff, { systemic: state.systemicVolume, pulmonary: state.pulmonaryVolume });

  // Move blood between the compartments by the difference between right and left output. This is
  // what couples the two ventricles: a failing right ventricle empties the pulmonary compartment,
  // and the left ventricle then has nothing to eject.
  const netMlPerSecond = ((h.rvOutput - h.cardiacOutput) * 1000) / 60;

  // Fluid, blood and diuretic, all of which take time. Nothing here is a step change in volume:
  // a bag runs in at a rate, crystalloid leaves the vessels afterwards, and a diuretic works only
  // as fast as the kidney it is given to is perfused.
  applyActions(next, state, h, dtMin);
  const totalMl = totalVolumeMl(p, next);

  // Congestion. Above the filtration threshold, fluid leaves the pulmonary capillaries faster than
  // the lymphatics can return it, and what is left behind floods alveoli. The lymphatic ceiling is
  // what makes this acute: a pressure a chronically congested patient tolerates floods a lung that
  // has had no time to recruit lymphatic capacity.
  const filtration = pulmonaryFiltration(h.wedge); // mL/min out of the vasculature
  const lymph = Math.min(CIRC.lymphMaxFlow.value, state.lungWater * CIRC.lymphRate.value);
  next.lungWater = Math.max(0, state.lungWater + (filtration - lymph) * dtMin);

  let pulmonary = state.pulmonaryVolume + netMlPerSecond * STEP - filtration * dtMin;
  pulmonary = Math.max(60, Math.min(totalMl * 0.35, pulmonary));
  next.pulmonaryVolume = pulmonary;
  // Total blood volume now has three places to be: the two vascular compartments and the lung
  // interstitium. Fluid that filters out is fluid the circulation no longer has.
  next.systemicVolume = Math.max(100, totalMl - pulmonary - next.lungWater);

  // Myocardial oxygen balance feeds back on contractility, over minutes. A ventricle whose supply
  // has fallen behind its demand loses contractility; restoring the supply recovers it on the same
  // timescale. Nothing here knows which drug is running: the loop closes on pressures and rate.
  next.lvPerfusion = chasePerfusion(state.lvPerfusion, h.lvSupplyDemand);
  next.rvPerfusion = chasePerfusion(state.rvPerfusion, h.rvSupplyDemand);

  // Consequences. A risk that has been held long enough stops being a risk, and from then on the
  // patient carries it: the rhythm changes, or the gut starts producing lactate that reducing the
  // vasoconstrictor will not take back.
  applyEvents(p, next, state, receptors, h);

  // Baroreflex: a first-order chase towards the output the current pressure error calls for.
  const error = (REFLEX.setpointMap.value - h.map) / REFLEX.errorScale.value;
  const targetReflex = Math.max(-1, Math.min(1, error)) * p.baroreflexGain;
  next.reflex = state.reflex + ((targetReflex - state.reflex) / REFLEX.tau.value) * STEP;

  // Lactate: anaerobic production when oxygen delivery is inadequate, plus the β₂-driven aerobic
  // production that makes adrenaline raise lactate in a patient who is not hypoperfused at all,
  // plus the patient's own non-hypoxic production. Cleared first order.
  // Lactate comes from three places the model keeps separate: oxygen delivery that has fallen
  // below the critical index, β₂-driven aerobic glycolysis, and whatever the illness itself is
  // producing. Only the first falls when an inotrope raises the cardiac output.
  const do2Index = h.do2 / bsa(p.weightKg);
  const deliveryDeficit = Math.max(0, METAB.criticalDo2Index.value - do2Index) * bsa(p.weightKg);
  const production =
    deliveryDeficit * METAB.lactatePerDo2Deficit.value +
    (h.oxygenDebt / 100) * METAB.lactatePerO2Debt.value +
    aerobicLactate(receptors) +
    p.lactateProduction * regionalPerfusionFactor(do2Index) +
    next.gutIschaemia * EVENTS.mesentericLactate.value;
  const clearance = METAB.lactateClearanceRate.value * p.lactateClearance * (next.lactate - METAB.lactateBaseline.value);
  // Production is mmol/min and clearance is per minute, so both are scaled to the step in minutes.
  const volumeOfDistribution = 0.5 * p.weightKg; // litres
  next.lactate = Math.max(0.2, state.lactate + (production / volumeOfDistribution - clearance) * dtMin);

  next.cyclePhase = (state.cyclePhase + (STEP * h.heartRate) / 60) % 1;
  return next;
}

/**
 * Risks that have become events.
 *
 * Deterministic by construction: an index held above a threshold for a stated time produces the
 * consequence, every run, for everybody. Nothing here knows a drug's name; it reads the same two
 * indices the monitor shows, which are themselves computed from receptor occupancy and exposure.
 */
function applyEvents(
  p: PatientParams,
  next: SimState,
  state: SimState,
  receptors: ReceptorActivity,
  h: Solution,
) {
  const arrhythmia = arrhythmiaIndex(receptors, h.heartRate);
  const ischaemia = ischaemiaIndex(
    receptors,
    state.exposure.norepinephrine * 10 + state.exposure.phenylephrine / 10 + state.exposure.vasopressin * 100,
  );
  const events = state.events;
  const add = (kind: SimEvent['kind'], text: string, consequence: string) => {
    next.events = [...next.events, { id: next.events.length + 1, t: next.t, kind, text, consequence }];
  };
  next.events = events;

  // Rhythm. Ectopy appears and disappears with the drive; fibrillation does not go back on its own.
  next.rhythmHold = arrhythmia >= EVENTS.fibrillationIndex.value ? state.rhythmHold + STEP : 0;
  if (state.rhythm !== 'fibrillation') {
    if (next.rhythmHold >= EVENTS.fibrillationHoldMin.value * 60) {
      next.rhythm = 'fibrillation';
      add(
        'rhythm',
        'Atrial fibrillation',
        `Atrial contraction is lost, so both ventricles fill to a smaller end-diastolic volume at the same filling pressure. This ventricle was relying on the atrium for ${Math.round(
          atrialFillingShare(p.lvStiffness) * 100,
        )}% of its filling, and the model takes that away and does not give it back when the drive is reduced.`,
      );
    } else {
      const ectopic =
        arrhythmia >=
        EVENTS.ectopyIndex.value * (state.rhythm === 'ectopy' ? EVENTS.ectopyClearFraction.value : 1);
      if (ectopic && state.rhythm === 'sinus') {
        next.rhythm = 'ectopy';
        add(
          'rhythm',
          'Frequent ventricular ectopy',
          'No haemodynamic cost yet. It is the substrate being built: reduce the drive and it settles, hold it and the rhythm goes.',
        );
      } else if (!ectopic && state.rhythm === 'ectopy') {
        next.rhythm = 'sinus';
        add('rhythm', 'Ectopy settles', 'The drive came down before the rhythm did.');
      }
    }
  }

  // Ischaemia. Digits first, gut later, and the gut keeps the consequence.
  next.digitalHold = ischaemia >= EVENTS.digitalIndex.value ? state.digitalHold + STEP : 0;
  if (next.digitalHold >= EVENTS.digitalHoldMin.value * 60 && !events.some((e) => e.text.startsWith('Digital'))) {
    add(
      'ischaemia',
      'Digital ischaemia',
      'The fingertips and toes are dusky. No number on the monitor changed, which is the point: this is a cost of the pressure that the pressure does not show.',
    );
  }
  next.mesentericHold = ischaemia >= EVENTS.mesentericIndex.value ? state.mesentericHold + STEP : 0;
  const ischaemic = next.mesentericHold >= EVENTS.mesentericHoldMin.value * 60;
  if (ischaemic) {
    next.gutIschaemia = Math.min(1, state.gutIschaemia + STEP / 60 / 10);
    if (state.gutIschaemia === 0) {
      add(
        'ischaemia',
        'Mesenteric ischaemia',
        'The gut is producing lactate, and it goes on producing it long after the infusion is reduced. From here the lactate on the screen is no longer telling you about oxygen delivery alone.',
      );
    }
  } else {
    next.gutIschaemia = Math.max(0, state.gutIschaemia - STEP / 60 / EVENTS.mesentericRecoveryMin.value);
  }
}

/**
 * How much of the patient's own lactate production is still running, given regional perfusion.
 *
 * Illness-driven lactate is not one thing. Part of it is regional hypoperfusion — a splanchnic bed
 * below its own critical delivery while the whole body is above the global one — and that part
 * falls when the circulation is restored. The rest is cytopathic production and impaired
 * clearance, and no amount of cardiac output touches it. The floor keeps the two visibly separate.
 */
/**
 * One step of every timed action, written onto `next`.
 *
 * Crystalloid, blood and a loop diuretic differ in what they do, not in how they are handled: each
 * moves volume, and the circulation finds out about it through the volume alone. The diuretic is
 * the only one that asks the model a question back — it reads the renal perfusion pressure the
 * circulation has arrived at — which is why a diuretic given to an unperfused kidney does nothing.
 */
function applyActions(next: SimState, state: SimState, h: Solution, dtMin: number) {
  if (state.actions.length === 0 && state.crystalloidIvMl <= 0) {
    next.actions = state.actions;
    return;
  }
  let volume = state.volumeDeltaMl;
  let crystalloidIv = state.crystalloidIvMl;
  let crystalloidGiven = state.crystalloidGivenMl;
  let redCells = state.redCellMl;
  const remaining: TimedAction[] = [];

  for (const a of state.actions) {
    if (a.kind === 'diuretic') {
      const since = (next.t - a.givenAtT) / 60; // minutes
      const shape = diureticShape(since);
      if (shape < 0.01 && since > FLUID.diureticOnsetTau.value) continue; // the dose is spent
      const renal = renalResponse(h.map - h.cvp);
      // Dose enters saturating, not proportionally: twice the dose is not twice the urine.
      const doseFactor = (2 * a.doseMg) / (a.doseMg + FLUID.diureticReferenceDoseMg.value);
      volume -= FLUID.diureticPeakMlPerMin.value * shape * doseFactor * renal * dtMin;
      remaining.push(a);
      continue;
    }
    const given = Math.min(a.remainingMl, a.mlPerMin * dtMin);
    volume += given;
    if (a.kind === 'crystalloid') {
      crystalloidIv += given;
      crystalloidGiven += given;
    } else {
      redCells += given * FLUID.redCellFraction.value;
    }
    const left = a.remainingMl - given;
    if (left > 0.01) remaining.push({ ...a, remainingMl: left });
  }

  // Crystalloid does not stay where it is put. What is in excess of the retained share leaves the
  // vessels with its own time constant, which is why the third bolus achieves less than the first.
  const retained = crystalloidGiven * FLUID.crystalloidRetention.value;
  const excess = crystalloidIv - retained;
  if (excess > 0) {
    const leak = (excess * dtMin) / FLUID.crystalloidTau.value;
    crystalloidIv -= leak;
    volume -= leak;
  }

  next.volumeDeltaMl = volume;
  next.crystalloidIvMl = crystalloidIv;
  next.crystalloidGivenMl = crystalloidGiven;
  next.redCellMl = redCells;
  next.actions = remaining;
}

/**
 * How much of a diuretic's effect the kidney can express, from the renal perfusion pressure it is
 * seeing. Nothing below the floor, full effect at the reference, linear between. This is the term
 * that makes a diuretic useless until the circulation is dealt with.
 */
export function renalResponse(perfusionPressure: number): number {
  const floor = FLUID.renalPerfusionFloor.value;
  const ref = FLUID.renalPerfusionRef.value;
  return Math.max(0, Math.min(1, (perfusionPressure - floor) / (ref - floor)));
}

/**
 * The shape of an intravenous loop diuretic's effect over time: a difference of exponentials,
 * normalised so that its peak is 1. Rise and fall are the two time constants in config.
 */
export function diureticShape(minutesSince: number): number {
  if (minutesSince <= 0) return 0;
  const on = FLUID.diureticOnsetTau.value;
  const off = FLUID.diureticDecayTau.value;
  const peakTime = (Math.log(off / on) * (on * off)) / (off - on);
  const raw = (t: number) => Math.exp(-t / off) - Math.exp(-t / on);
  return raw(minutesSince) / raw(peakTime);
}

export function regionalPerfusionFactor(do2Index: number): number {
  const ratio = METAB.regionalCriticalDo2Index.value / Math.max(1, do2Index);
  return Math.max(METAB.regionalLactateFloor.value, Math.min(1.6, ratio));
}

/**
 * One step of the contractility-follows-perfusion loop. Coronary reserve means a ratio above the
 * reference buys nothing, so the target is capped at 1; below it, contractility is derated with a
 * floor, and the move takes minutes.
 */
function chasePerfusion(current: number, supplyDemand: number): number {
  const target = Math.max(
    CARD.ischaemicFloor.value,
    Math.min(1, (Math.max(0, supplyDemand) / CARD.coronaryReserve.value) ** CARD.ischaemicExponent.value),
  );
  return current + ((target - current) / CARD.perfusionTau.value) * STEP;
}

/** Run the simulation forward by `seconds`, returning the final state. */
export function advance(
  p: PatientParams,
  state: SimState,
  infusions: Record<DrugId, Infusion>,
  seconds: number,
  boluses?: Partial<Record<DrugId, number>>,
): SimState {
  let s = state;
  const steps = Math.max(1, Math.round(seconds / STEP));
  for (let i = 0; i < steps; i++) s = step(p, s, infusions, i === 0 ? boluses : undefined);
  return s;
}

/** Settle a patient to a steady state, for a scenario's starting point. */
export function settle(p: PatientParams, infusions = noInfusions(), minutes = 12): { state: SimState; frame: Frame } {
  let s = initialState(p);
  s = advance(p, s, infusions, minutes * 60);
  s.t = 0;
  return { state: s, frame: evaluate(p, s) };
}

export { NORMAL, CIRC };
