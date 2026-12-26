// The cardiovascular model.
//
// Two compartments (systemic and pulmonary) and two ventricles, each a time-varying elastance pump.
// Nothing in here knows about drugs: it takes a set of effective properties and returns a circulation.
//
// The three ideas the whole model rests on:
//
//  1. VENOUS RETURN. Blood volume above the unstressed volume generates the mean systemic filling
//     pressure, Pmsf = (V − V₀)/C. Flow back to the heart is (Pmsf − Pra)/Rvr (Guyton 1955). Venous
//     tone changes V₀, so venoconstriction raises preload without any change in blood volume.
//  2. THE CARDIAC FUNCTION CURVE. Each ventricle's stroke volume follows from its end-diastolic
//     volume, its end-systolic elastance and the arterial elastance it ejects into:
//     SV = Ees·(EDV − V₀)/(Ees + Ea) (Suga & Sagawa 1974; Sunagawa 1983). The weaker the ventricle,
//     the more of its stroke volume a rise in afterload costs.
//  3. THE INTERSECTION. Right atrial pressure settles where venous return equals right ventricular
//     output. The model solves for that point every step rather than assuming it.
//
// The two compartments hold different volumes, and the difference between right and left output
// moves blood between them. That is what makes right ventricular failure reduce left ventricular
// preload, instead of having to be written in by hand.

import { CARD, CIRC, RESISTANCE, WOOD_TO_DYN, METAB } from './config';
import type { Haemodynamics } from './types';

/** The patient's properties after the drugs and reflexes have acted on them. */
export interface EffectiveParams {
  weightKg: number;
  bloodVolumeMl: number;
  /** Multiplies the unstressed systemic volume. Above 1 = venodilated. */
  venousCapacitance: number;
  lvEes: number;
  rvEes: number;
  lvStiffness: number;
  rvStiffness: number;
  /** Multiplies the reference systemic resistance. */
  arterialTone: number;
  /** Multiplies coronary resistance. 1 is an unconstricted bed. */
  coronaryTone: number;
  /** Multiplies the reference pulmonary resistance. */
  pulmonaryTone: number;
  heartRate: number;
  vo2: number;
  /** Fraction of pulmonary blood flow bypassing ventilated alveoli, 0–1. */
  shunt: number;
  haemoglobin: number;
  /** 1 in sinus rhythm; below 1 when atrial contraction has been lost. */
  atrialKick: number;
  sao2: number;
}

/** Volumes carried between steps. */
export interface CompartmentVolumes {
  systemic: number;
  pulmonary: number;
}


/**
 * Total arterial compliance at a given vasoconstrictor tone, mL/mmHg.
 *
 * Constricting the arterial tree stiffens it, so the same stroke volume opens a wider pulse
 * pressure at a high resistance. One share of compliance is insensitive to tone and the remainder
 * scales with it; the remainder is derived here rather than written down, so the two cannot drift
 * out of sum and silently move the compliance a patient at normal tone sees.
 */
export function arterialCompliance(arterialTone: number): number {
  const fixed = CIRC.arterialComplianceToneFloor.value;
  const variable = 1 - fixed;
  return CIRC.arterialComplianceRef.value / (fixed + variable * Math.max(0.3, arterialTone));
}

/**
 * Systolic duration, seconds. Systole shortens with rate, but much less than diastole does.
 *
 * The two coefficients live in config.ts rather than here. They were bare numbers on this line
 * until a sweep for documented constants the engine never reads turned up a systolicFraction in
 * that file, labelled measured, printed in the sources sheet, and consulted by nothing.
 */
export function systolicTime(heartRate: number): number {
  const cycle = 60 / heartRate;
  return Math.min(0.5 * cycle, CIRC.systolicFloor.value + CIRC.systolicPerCycle.value * cycle);
}

/**
 * End-diastolic volume a ventricle would reach, given unlimited filling time.
 *
 * The end-diastolic pressure–volume relation is exponential: P = s·P₀·(e^{k(V − V₀)} − 1), inverted
 * here to give volume from pressure. Diastolic stiffness s scales the pressure a given volume
 * generates, which shifts the curve up and to the left: a stiff ventricle needs a higher filling
 * pressure for the same end-diastolic volume, and gains less volume for each further mmHg.
 */
function edvFromPressure(pressure: number, p0: number, k: number, v0: number, stiffness: number): number {
  const p = Math.max(0, pressure);
  const scale = p0 * Math.max(0.3, stiffness);
  return v0 + Math.log(1 + p / scale) / k;
}

/**
 * Pressure the passive ventricle generates at a given volume: the forward form of the relation
 * edvFromPressure() inverts. Exported so the pressure–volume loop can be drawn from the same
 * relation the solver uses rather than a sketch of it.
 */
export function diastolicPressure(volume: number, p0: number, k: number, v0: number, stiffness: number): number {
  const scale = p0 * Math.max(0.3, stiffness);
  return scale * (Math.exp(k * Math.max(0, volume - v0)) - 1);
}

/**
 * Left atrial pressure from the volume held in the pulmonary compartment.
 *
 * Linear at the compliance of the bed up to a knee, then progressively stiffer: the same form the
 * ventricles' passive filling uses. A single linear compliance is what let this model drive the
 * wedge pressure past 40 mmHg on a vasoconstrictor, which is a pressure a patient does not walk
 * away from and the monitor was reporting without consequence.
 */
export function pulmonaryPressure(volume: number): number {
  const stressed = volume - CIRC.pulmonaryUnstressedMl.value;
  if (stressed <= 0) return 0;
  const knee = CIRC.pulmonaryKneePressure.value;
  const kneeVolume = knee * CIRC.pulmonaryCompliance.value;
  if (stressed <= kneeVolume) return stressed / CIRC.pulmonaryCompliance.value;
  // Above the knee compliance falls exponentially, matched in slope at the knee so the curve is
  // smooth: P = knee + A(e^{k(V − Vknee)} − 1) with A = 1/(Ck).
  const k = CIRC.pulmonaryStiffK.value;
  const a = 1 / (CIRC.pulmonaryCompliance.value * k);
  return knee + a * (Math.exp(k * (stressed - kneeVolume)) - 1);
}

/** Net filtration out of the pulmonary capillaries, mL/min, at a given left atrial pressure. */
export function pulmonaryFiltration(wedge: number): number {
  return Math.max(0, wedge - CIRC.filtrationThreshold.value) * CIRC.filtrationCoefficient.value;
}

/**
 * Shunt fraction produced by a given amount of extravascular lung water. Flooded alveoli are
 * perfused and not ventilated, so their blood leaves the lung at mixed venous saturation.
 *
 * The relationship between lung water and shunt is not established well enough to state precisely.
 * This is a saturating curve with a documented half-point, and it is labelled an assumption.
 */
export function shuntFromLungWater(lungWater: number): number {
  const w = Math.max(0, lungWater);
  return (CIRC.maxShunt.value * w) / (w + CIRC.shuntHalfWater.value);
}

/**
 * Venous capacitance after recruitment saturates.
 *
 * Venodilation is linear: a vessel can always be dilated further. Venoconstriction is not. The
 * unstressed volume a vasoconstrictor can recruit is the splanchnic reservoir, and it is finite,
 * so the curve approaches a ceiling. Without that ceiling, escalating a pure vasoconstrictor
 * recruits preload without limit and the recruited preload always beats the afterload cost — which
 * is exactly how this model used to make norepinephrine improve every column in cardiogenic shock.
 *
 * Applies to every patient and every drug. Nothing here knows which drug is running.
 */
/**
 * Functional tricuspid regurgitation as a share of right ventricular stroke volume, from how far
 * the ventricle has dilated. Zero until the annulus stretches, then saturating.
 */
export function tricuspidRegurgitation(rvEdv: number): number {
  const over = rvEdv - CIRC.tricuspidDilationVolume.value;
  if (over <= 0) return 0;
  return (CIRC.tricuspidMaxRegurgitation.value * over) / (over + CIRC.tricuspidScaleVolume.value);
}

export function recruitedCapacitance(raw: number): number {
  if (raw >= 1) return raw; // venodilation: no ceiling
  const demand = 1 - Math.max(0, raw);
  const recruited = CIRC.maxRecruitableFraction.value * (1 - Math.exp(-demand / CIRC.recruitmentScale.value));
  return 1 - recruited;
}

/** The fraction of possible filling that a given diastole achieves. */
export function fillingFraction(heartRate: number): number {
  const diastole = Math.max(0.04, 60 / heartRate - systolicTime(heartRate));
  return 1 - Math.exp(-diastole / CIRC.fillingTimeConstant.value);
}

/**
 * Effective arterial elastance: the load the ventricle sees, from the downstream resistance and the
 * length of the cycle (Sunagawa 1983). R is in mmHg·s/mL, so Ea comes out in mmHg/mL.
 */
export function arterialElastance(resistanceWood: number, heartRate: number): number {
  const rSeconds = resistanceWood * 0.06; // mmHg/(L/min) → mmHg·s/mL
  const cycle = 60 / heartRate;
  return rSeconds / Math.max(0.2, cycle - systolicTime(heartRate) * 0.5);
}

/**
 * Stroke volume from preload, contractility, afterload and the pressure the ventricle ejects
 * against.
 *
 * Ees·(EDV − V₀) is the pressure the ventricle could generate if it did not eject at all. The
 * ventricle ejects until its own falling pressure meets the pressure in the vessel ahead of it,
 * which is the downstream pressure plus Ea·SV. Hence
 *
 *   SV = (Ees·(EDV − V₀) − P_downstream) / (Ees + Ea)
 *
 * For the left ventricle the downstream pressure is the central venous pressure and barely matters.
 * For the right ventricle it is the left atrial pressure, and it matters a great deal: a left
 * ventricle that cannot clear its atrium raises right ventricular afterload and limits right
 * ventricular output. That is the feedback that keeps a failing left heart from flooding the lungs
 * without limit.
 */
export function strokeVolume(edv: number, ees: number, ea: number, v0: number, downstream = 0): number {
  return Math.max(0, (ees * (edv - v0) - downstream) / (ees + ea));
}

export interface Solution extends Haemodynamics {
  /** Flow out of the right ventricle, L/min (differs from the left during a transient). */
  rvOutput: number;
  /** Multiplier the shared septum is adding to left ventricular stiffness. 1 = none. */
  septalLoad: number;
  /**
   * Share of right ventricular stroke volume going backwards through a dilated tricuspid annulus.
   * Nothing opens this valve but dilation, so it is a consequence of the loading, not a property
   * of the patient.
   */
  tricuspidRegurgitation: number;
  /** The venous-return and cardiac-function curves, for the Guyton plot. */
  curves: { pra: number; venousReturn: number; cardiacOutput: number }[];
}

/**
 * Solve the circulation for one instant, given the compartment volumes.
 * Right atrial pressure is found by bisection on the intersection of venous return and right
 * ventricular output, which is deterministic and converges in about twenty halvings.
 */
export function solve(p: EffectiveParams, vol: CompartmentVolumes): Solution {
  const hr = Math.max(25, Math.min(220, p.heartRate));
  const svrWood = RESISTANCE.systemic.value * Math.max(0.1, p.arterialTone);
  const pvrWood = RESISTANCE.pulmonary.value * Math.max(0.1, p.pulmonaryTone);
  // Atrial contraction finishes the filling. Lose it, as in atrial fibrillation, and both
  // ventricles reach a smaller end-diastolic volume at the same filling pressure.
  const fill = fillingFraction(hr) * p.atrialKick;

  // Systemic venous compartment.
  const unstressedSys = CIRC.unstressedFraction.value * p.bloodVolumeMl * recruitedCapacitance(p.venousCapacitance);
  const pmsf = Math.max(0, (vol.systemic - unstressedSys) / CIRC.systemicCompliance.value);

  // Left atrial (≈ wedge) pressure from the pulmonary compartment.
  const wedge = pulmonaryPressure(vol.pulmonary);

  // Right ventricle first: output rises with Pra, venous return falls with it. Find where they
  // cross. The left ventricle is solved afterwards, because how distended the right ventricle is
  // changes how stiff the left ventricle is through the shared septum.
  const eaRv = arterialElastance(pvrWood, hr);
  const rvOutputAt = (pra: number) => {
    const edvFull = edvFromPressure(pra, CIRC.rvEdpvrP0.value, CIRC.rvEdpvrK.value, CIRC.rvV0Diastolic.value, p.rvStiffness);
    const edv = CIRC.rvV0Diastolic.value + (edvFull - CIRC.rvV0Diastolic.value) * fill;
    // The right ventricle must lift blood past the left atrium: the wedge pressure is its
    // downstream pressure, so a congested left heart limits right ventricular output.
    const sv = strokeVolume(edv, p.rvEes, eaRv, CIRC.rvV0.value, wedge);
    // A right ventricle that dilates far enough stretches its own annulus, and part of each beat
    // then goes backwards into the right atrium instead of into the lungs. The ventricle is still
    // doing the work; the lungs are not getting it, and the atrium is wearing it.
    const regurgitant = tricuspidRegurgitation(edv);
    return { edv, sv, regurgitant, flow: (sv * (1 - regurgitant) * hr) / 1000 };
  };
  const venousReturnAt = (pra: number) => Math.max(0, (pmsf - pra) / CIRC.resistanceToVenousReturn.value);

  let lo = 0;
  let hi = Math.max(1, pmsf);
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    // Above the crossing point the heart ejects more than the veins return.
    if (rvOutputAt(mid).flow > venousReturnAt(mid)) hi = mid;
    else lo = mid;
  }
  const pra = (lo + hi) / 2;
  const rv = rvOutputAt(pra);
  const rvOutput = Math.min(rv.flow, venousReturnAt(pra));

  // Ventricular interdependence: a distended right ventricle pushes the septum into the left
  // ventricle, which raises left ventricular diastolic stiffness. This is why filling a failing
  // right ventricle can reduce left ventricular filling rather than improve it.
  const septalLoad =
    1 +
    CIRC.ventricularInterdependence.value *
      Math.max(0, (rv.edv - CIRC.rvDilationThreshold.value) / 100);

  // Left ventricle. Its load does not depend on Pra, so once the septal effect is known it can be
  // solved directly.
  const eaLv = arterialElastance(svrWood, hr);
  const lvEdvFull = edvFromPressure(
    wedge,
    CIRC.lvEdpvrP0.value,
    CIRC.lvEdpvrK.value,
    CIRC.lvV0Diastolic.value,
    p.lvStiffness * septalLoad,
  );
  const lvEdv = CIRC.lvV0Diastolic.value + (lvEdvFull - CIRC.lvV0Diastolic.value) * fill;
  const svLv = strokeVolume(lvEdv, p.lvEes, eaLv, CIRC.lvV0.value, 0);
  const coLv = (svLv * hr) / 1000;

  // Pressures.
  const map = coLv * svrWood + pra;
  const mpap = rvOutput * pvrWood + wedge;

  // Pulse pressure from stroke volume and arterial compliance. Vasoconstriction stiffens the
  // arterial tree, so the same stroke volume gives a wider pulse pressure at a high resistance.
  const cArt = arterialCompliance(p.arterialTone);
  const tau = svrWood * 0.06 * cArt; // seconds
  const cycle = 60 / hr;
  const decay = Math.exp(-cycle / Math.max(0.05, tau));
  const pulse = ((svLv / cArt) * (1 - decay)) / (1 - decay * CIRC.windkesselReservoir.value);
  // The split is two thirds up, one third down, so that (S + 2D)/3 returns the mean exactly. The
  // previous 0.62/0.38 split left the three numbers disagreeing by about 5 mmHg at a wide pulse
  // pressure, and the first thing anyone does with a displayed S, D and mean is check that triple.
  const systolic = map + (pulse * 2) / 3;
  const diastolic = Math.max(5, map - pulse / 3);

  // Oxygen transport. Consumption is met until extraction reaches its ceiling; beyond that the
  // body takes what it can and runs an oxygen debt, which is where lactate comes from.
  //
  // Shunted blood leaves the lung at mixed venous saturation, and mixed venous saturation depends
  // on arterial saturation, so the two are solved together by fixed-point iteration. The loop gain
  // is the shunt fraction, at most 0.45 by construction, so it converges geometrically; it stops
  // when the saturation stops moving, and then everything else is computed once more from the
  // saturation that is reported. Computing them inside the loop left the published DO₂ and SvO₂
  // belonging to the previous pass's SaO₂, so the three numbers on the monitor did not quite
  // satisfy the Fick equation a learner would check them with.
  const shunt = Math.min(0.95, Math.max(0, p.shunt));
  const oxygenAt = (arterial: number) => {
    const cao2 = METAB.hbO2Capacity.value * (p.haemoglobin / 10) * arterial * 10; // mL O₂ per litre
    const delivery = coLv * cao2;
    const achieved = Math.min(p.vo2, delivery * METAB.maxExtraction.value);
    const extraction = delivery > 0 ? achieved / delivery : METAB.maxExtraction.value;
    return { do2: delivery, oxygenDebt: p.vo2 - achieved, svo2: Math.max(0.03, arterial * (1 - extraction)) };
  };
  let sao2 = p.sao2;
  for (let i = 0; i < 30; i++) {
    const next = (1 - shunt) * p.sao2 + shunt * oxygenAt(sao2).svo2;
    const moved = Math.abs(next - sao2);
    sao2 = next;
    if (moved < 1e-9) break;
  }
  const { do2, oxygenDebt, svo2 } = oxygenAt(sao2);

  // Myocardial oxygen balance. Supply is the pressure across the coronary bed during the part of
  // the cycle it is open; demand is the rate–pressure product. Both ventricles, both reported.
  const diastolicFraction = Math.max(0.1, 1 - (systolicTime(hr) * hr) / 60);
  // Demand is the rate–pressure product scaled by wall stress rather than by pressure alone.
  // Laplace gives the stress in the wall of a chamber as pressure times radius over twice the
  // thickness, and with no wall thickness in this model and radius going as the cube root of
  // volume, what a dilated ventricle adds over a small one at the same pressure is (V/Vref)^(1/3).
  // The rate–pressure product is a bedside surrogate that leaves the volume out; this puts it back,
  // which is the only reason a dilated ventricle costs itself more to beat than a full one does.
  // At the reference volume the factor is exactly 1, so the reference ratios above are unmoved.
  const lvWallStress = (lvEdv / CARD.referenceLvEdv.value) ** (1 / 3);
  const lvDemand = Math.max(0.5, ((hr * systolic) / 1000) * lvWallStress);
  // Supply is the driving pressure divided by the resistance of the bed it crosses. Until the
  // coronary tone term existed the resistance was fixed, so a drug that raised the diastolic
  // pressure handed every bit of that rise to the myocardium; an α₁ agonist constricts the coronary
  // bed as well, and keeps some of it back.
  const lvSupplyDemand =
    (Math.max(0, diastolic - wedge) * diastolicFraction) / p.coronaryTone / lvDemand / CARD.lvSupplyDemandRef.value;
  // The right ventricle is perfused through the whole cycle while its pressures stay low, so its
  // driving pressure is mean arterial minus right atrial, and its demand follows pulmonary pressure.
  const rvDemand = Math.max(0.3, (hr * mpap) / 1000);
  const rvSupplyDemand =
    (Math.max(0, map - pra) / p.coronaryTone / rvDemand) / CARD.rvSupplyDemandRef.value;

  const curves: Solution['curves'] = [];
  const top = Math.max(2, pmsf) * 1.05;
  for (let i = 0; i <= 24; i++) {
    const x = (top * i) / 24;
    curves.push({ pra: x, venousReturn: venousReturnAt(x), cardiacOutput: rvOutputAt(x).flow });
  }

  return {
    heartRate: hr,
    strokeVolume: svLv,
    cardiacOutput: coLv,
    map,
    systolic,
    diastolic,
    svr: ((map - pra) / Math.max(0.1, coLv)) * WOOD_TO_DYN,
    pvr: ((mpap - wedge) / Math.max(0.1, rvOutput)) * WOOD_TO_DYN,
    cvp: pra,
    pmsf,
    wedge,
    mpap,
    lvEdv,
    rvEdv: rv.edv,
    rvStrokeVolume: rv.sv,
    arterialElastance: eaLv,
    coupling: eaLv / Math.max(0.1, p.lvEes),
    do2,
    svo2,
    lvSupplyDemand,
    rvSupplyDemand,
    shunt,
    sao2,
    oxygenDebt,
    lactate: 0, // filled in by the simulation, which carries lactate between steps
    ratePressureProduct: hr * systolic,
    strokeWork: svLv * (map - wedge),
    rvOutput,
    septalLoad,
    tricuspidRegurgitation: rv.regurgitant,
    curves,
  };
}

/**
 * One arterial pressure waveform cycle, as a two-element Windkessel: the ventricle ejects into a
 * compliance that drains through the systemic resistance. The shape follows from the simulated
 * stroke volume, resistance, compliance and rate — it is not an animation.
 */
export function waveform(h: Haemodynamics, arterialTone: number, samples = 160): number[] {
  const cycle = 60 / h.heartRate;
  const ts = systolicTime(h.heartRate);
  const cArt = CIRC.arterialComplianceRef.value / (0.55 + 0.45 * Math.max(0.3, arterialTone));
  const rSeconds = (h.svr / WOOD_TO_DYN) * 0.06;
  const dt = cycle / samples;
  // Ejection follows a half-sine over systole, so the integral is the stroke volume.
  const peakFlow = (Math.PI * h.strokeVolume) / (2 * ts);
  let p = h.diastolic;
  const out: number[] = [];
  // Two passes: the first settles the starting pressure, the second is the waveform shown.
  for (let pass = 0; pass < 2; pass++) {
    if (pass === 1) out.length = 0;
    for (let i = 0; i < samples; i++) {
      const t = i * dt;
      const inflow = t < ts ? peakFlow * Math.sin((Math.PI * t) / ts) : 0;
      const outflow = (p - h.cvp) / rSeconds;
      p += ((inflow - outflow) / cArt) * dt;
      if (pass === 1) out.push(p);
    }
  }
  // A dicrotic notch at valve closure: the small backflow as the aortic valve shuts.
  const notch = Math.round((ts / cycle) * samples);
  for (let i = 0; i < 5 && notch + i < out.length; i++) {
    out[notch + i] -= (h.systolic - h.diastolic) * 0.06 * Math.sin((Math.PI * i) / 5);
  }
  return out;
}
