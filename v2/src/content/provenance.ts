// Who wrote this, who checked it, and when.
//
// A teaching tool that cites trials is making a claim about its own reliability, and that claim
// needs a name against it. Until a clinician has read the content and put their name here, the
// interface says so in as many words rather than letting the citations imply a review that has not
// happened. Nothing in this file is decorative: the About page, the footer and the exported
// debrief all read it, and if `reviewer` is null they all say the content is unreviewed.

declare const __BUILD_COMMIT__: string;
declare const __BUILD_DATE__: string;

export interface Person {
  name: string;
  /** Qualifications and post, as the person wants them shown. */
  role: string;
}

export const PROVENANCE = {
  /** The person responsible for the physiology, the pharmacology and the prose. */
  author: null as Person | null,
  /** The clinician who has read the content against current practice and signed it off. */
  reviewer: null as Person | null,
  /** The date the reviewer signed the content off, ISO. Null until they have. */
  reviewedOn: null as string | null,
  /** The named version of the application, moved by hand when the changelog gains an entry. */
  version: '2.0.0-alpha',
  /** Stamped by the build. */
  commit: typeof __BUILD_COMMIT__ === 'string' ? __BUILD_COMMIT__ : 'dev',
  builtOn: typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : 'dev',
};

export interface ChangelogEntry {
  version: string;
  date: string;
  /** What changed, in the terms a user of the tool would notice. */
  changes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.0.0-alpha',
    date: '2026-12-19',
    changes: [
      'Version 2 is a separate application at /v2/. Version 1 is unchanged and still at the root.',
      'Congestion has a cost: filling pressure above the filtration threshold floods alveoli, which shunts blood past them and drops the arterial saturation. It builds over minutes and clears far more slowly.',
      'The inotropes work as inotropes. Dobutamine and milrinone raise cardiac output through contractility rather than through heart rate, and milrinone unloads the pulmonary bed.',
      'Adrenaline no longer slows the heart as the dose rises: vagal reserve against direct β stimulation is small, so the reflex can oppose that drive but not beat it.',
      'Systolic, diastolic and mean pressures now agree with each other by construction.',
      'Lactate can be resuscitated. The part of it that comes from regional hypoperfusion falls when the circulation is restored; the rest does not.',
      'Fluid, blood and a loop diuretic are timed actions. Crystalloid leaks back out, red cells stay and carry oxygen, and a diuretic needs a perfused kidney.',
      'A dilated right ventricle leaks through its own tricuspid annulus, so loading it costs forward output and raises the central venous pressure.',
      'Risks become events. Ectopy, atrial fibrillation, digital ischaemia and mesenteric ischaemia each appear at a stated threshold held for a stated time, and each costs something that stays on the screen.',
      'Dose units can be mcg/min or mcg/kg/min, with the other unit and the pump rate always shown beside the one you chose. The choice reaches noradrenaline and adrenaline, the two that are genuinely charted both ways; the inotropes stay per kilogram and phenylephrine stays per minute, because nowhere gives them the other way.',
      'Every reference was checked against PubMed for errata and retractions; the five that carry corrections now show them.',
      'The interface was rebuilt for a phone first, with a three-stage case page, a contrast and type-size floor that is enforced by a test, and a session that survives a reload.',
    ],
  },
];
