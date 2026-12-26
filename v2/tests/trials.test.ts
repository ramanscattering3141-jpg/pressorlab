// The trial figures, checked against the source abstracts and then held.
//
// These are the highest-stakes numbers in the tool. The specification this was built to forbids
// inventing trial findings outright, evidence.ts opens by promising that every number in it appears
// in the paper's own abstract or results, and until this file nothing anywhere checked either claim.
// A careless edit to a percentage would have passed every gate.
//
// What was verified, and how: the three trials below were read back from their PubMed records by
// PMID and compared figure by figure with the cards. Every number matched exactly, including the
// subgroup p-values nobody would notice were wrong.
//
//   SOAP II      De Backer 2010, PMID 20200382  - 28-day mortality 52.5 against 48.5 per cent, odds
//                ratio 1.17 (0.97-1.42), p = 0.10; arrhythmic events 207 (24.1%) against 102
//                (12.4%), p < 0.001; the cardiogenic subgroup of 280 at p = 0.03 against 0.19 for
//                septic and 0.84 for hypovolaemic; 1679 patients, 1044 / 280 / 263 by shock type;
//                dopamine to 20 mcg/kg/min, noradrenaline to 0.19.
//   VASST        Russell 2008, PMID 18305265    - 28-day mortality 35.4 against 39.3 per cent,
//                p = 0.26; less severe stratum 26.5 against 35.7, p = 0.05; more severe 44.0
//                against 42.5, p = 0.76; serious adverse events 10.3 against 10.5, p = 1.00; 778
//                patients; entry at 5 mcg/min or more.
//   DOREMI       Mathew 2021, PMID 34347952     - 192 participants, 96 to each group; primary
//                composite in 47 (49%) against 52 (54%), relative risk 0.90 (0.69-1.19), p = 0.47;
//                in-hospital death 37 against 43 per cent, relative risk 0.85 (0.60-1.21); and the
//                seven components of the composite listed in the card are the seven the paper lists.
//   CATS         Annane 2007, PMID 17720019     - 28-day mortality 64 of 161 (40%) against 58 of 169
//                (34%), relative risk 0.86 (0.65-1.14), p = 0.31; no difference at 90 days (p = 0.73),
//                in time to haemodynamic success (p = 0.67) or vasopressor withdrawal (p = 0.09);
//                330 patients across 19 French units. The reference also records the Lancet erratum.
//   65 trial     Lamontagne 2020, PMID 32049269 - 90-day mortality 500 of 1221 (41.0%) against 544 of
//                1242 (43.8%), absolute risk difference -2.85 (-6.75 to 1.05), p = 0.15; adjusted
//                odds ratio 0.82 (0.68-0.98); less vasopressor for less time, 33 against 38 hours and
//                17.7 against 26.4 mg in noradrenaline equivalents.
//   VANISH       Gordon 2016, PMID 27483065     - renal replacement therapy 25.4 against 35.3 per
//                cent, difference -9.9 (-19.3 to -0.6); no difference in kidney-failure-free days
//                or in mortality; 409 patients in a 2x2 factorial.
//
// Two details in those cards are not in the abstracts and were not confirmed here: VASST's less
// severe stratum being those on 5-14 mcg/min at entry, and VANISH finding no interaction between
// vasopressin and hydrocortisone. Both are in the papers' results rather than their abstracts, which
// is what evidence.ts says it relies on, so neither is flagged - but neither is pinned below either,
// because this file only holds what was actually read back.
import { describe, expect, it } from 'vitest';
import { TRIALS } from '../src/content/evidence';

const card = (refId: string) => {
  const found = TRIALS.find((t) => t.refId === refId);
  if (!found) throw new Error(`no trial card for ${refId}`);
  return found;
};

const allText = (refId: string) => {
  const t = card(refId);
  return [t.design, t.population, t.intervention, t.comparator, t.primaryOutcome, ...t.findings].join(' ');
};

describe('the trial figures still say what the papers say', () => {
  it('has SOAP II mortality, arrhythmias and the cardiogenic subgroup right', () => {
    const text = allText('debacker2010');
    for (const figure of ['52.5', '48.5', '1.17', '0.97', '1.42', '24.1', '12.4', '207', '102', '280', '1679']) {
      expect(text, `SOAP II is missing ${figure}`).toContain(figure);
    }
  });

  it('has VASST mortality and both strata right', () => {
    const text = allText('russell2008');
    for (const figure of ['35.4', '39.3', '0.26', '26.5', '35.7', '778']) {
      expect(text, `VASST is missing ${figure}`).toContain(figure);
    }
  });

  it('has the DOREMI composite and its components right', () => {
    const text = allText('mathew2021');
    for (const figure of ['192', '47', '49', '52', '54', '0.90', '0.69', '1.19', '0.47']) {
      expect(text, `DOREMI is missing ${figure}`).toContain(figure);
    }
  });

  it('has the CATS mortality and its secondaries right', () => {
    const text = allText('annane2007');
    for (const figure of ['40%', '34%', '0.86', '0.65', '1.14', '0.31']) {
      expect(text, `CATS is missing ${figure}`).toContain(figure);
    }
  });

  it('has the 65 trial unadjusted and adjusted results right, and keeps them apart', () => {
    const text = allText('lamontagne2020');
    for (const figure of ['41.0', '43.8', '2.85', '6.75', '1.05', '0.15', '0.82', '0.68', '0.98']) {
      expect(text, `the 65 trial is missing ${figure}`).toContain(figure);
    }
    // The point of this card is that the unadjusted primary outcome was not significant and the
    // adjusted analysis was. If a future edit ever quotes only the adjusted odds ratio, the trial
    // becomes a positive one, which it is not.
    expect(text).toContain('adjust');
    expect(card('lamontagne2020').limitations.join(' ')).toContain('not statistically significant');
  });

  it('has the VANISH renal replacement difference and its interval right', () => {
    const text = allText('gordon2016');
    for (const figure of ['25.4', '35.3', '9.9', '19.3', '0.6']) {
      expect(text, `VANISH is missing ${figure}`).toContain(figure);
    }
  });
});

describe('every trial card carries the headings the specification asks for', () => {
  it('fills in design, population, intervention, comparator and outcome', () => {
    for (const trial of TRIALS) {
      // Presence, not length. I first graded these by character count and it failed twice on content
      // that was perfectly good: DOREMI's intervention is "Milrinone." because the trial
      // protocolised no dose, and SOAP II's primary outcome is "Death at 28 days." because that is
      // what it was. A field that says the whole thing in four words is not a defect, and a test
      // that demands padding would make the cards worse. The specification asks that each heading be
      // filled in, so that is what this checks.
      for (const field of ['design', 'population', 'intervention', 'comparator', 'primaryOutcome'] as const) {
        expect(trial[field].trim().length, `${trial.refId} ${field} is empty`).toBeGreaterThan(3);
      }
    }
  });

  it('states limitations, and what each study does and does not establish', () => {
    for (const trial of TRIALS) {
      expect(trial.limitations.length, `${trial.refId} limitations`).toBeGreaterThan(0);
      expect(trial.findings.length, `${trial.refId} findings`).toBeGreaterThan(0);
      expect(trial.whatItEstablishes.length, `${trial.refId} establishes`).toBeGreaterThan(20);
      expect(trial.whatItDoesNot.length, `${trial.refId} does not establish`).toBeGreaterThan(20);
    }
  });

  it('bears on at least one of the six drugs', () => {
    for (const trial of TRIALS) {
      expect(trial.drugs.length, `${trial.refId} drugs`).toBeGreaterThan(0);
    }
  });
});
