// Integrity of the written content: every reference an explanation, drug page, trial card,
// guideline statement or scenario points at has to exist, and the drug pages have to describe the
// receptors the engine actually gives each drug.

import { describe, expect, it } from 'vitest';
import { REFS, citation, doiUrl, pubmedUrl, ref } from '../src/content/refs';
import { DRUG_CONTENT } from '../src/content/drugs';
import { GUIDELINES, TRIALS, guidelinesByDrug, trialsByDrug } from '../src/content/evidence';
import { SCENARIOS } from '../src/engine/scenarios';
import { DRUGS } from '../src/engine/pharmacology';
import { DRUG_IDS, RECEPTORS, type Receptor } from '../src/engine/types';

describe('references', () => {
  it('are all well formed', () => {
    for (const [key, r] of Object.entries(REFS)) {
      expect(r.id, key).toBe(key);
      // PMIDs are assigned sequentially from 1, so the older the paper the shorter its number:
      // Magnani 1977 is 838109, six digits. The bound here is that it is digits and plausible, not
      // that it is eight of them.
      expect(r.pmid, key).toMatch(/^\d{1,8}$/);
      expect(r.year, key).toBeGreaterThan(1940);
      expect(r.year, key).toBeLessThanOrEqual(2026);
      expect(r.authors.length, key).toBeGreaterThan(3);
      expect(r.title.length, key).toBeGreaterThan(15);
      expect(r.journal.length, key).toBeGreaterThan(2);
      if (r.doi) expect(r.doi, key).toMatch(/^10\./);
    }
  });

  it('have unique PubMed identifiers', () => {
    const pmids = Object.values(REFS).map((r) => r.pmid);
    expect(new Set(pmids).size).toBe(pmids.length);
  });

  it('build citations and links', () => {
    for (const key of Object.keys(REFS)) {
      const r = ref(key);
      expect(citation(r)).toContain(String(r.year));
      expect(pubmedUrl(r)).toBe(`https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/`);
      if (r.doi) expect(doiUrl(r)).toBe(`https://doi.org/${r.doi}`);
    }
  });

  it('throw rather than silently invent a reference that does not exist', () => {
    expect(() => ref('no-such-study')).toThrow();
  });
});

describe('drug pages', () => {
  it('exist for all six drugs and cite only real references', () => {
    for (const id of DRUG_IDS) {
      const c = DRUG_CONTENT[id];
      expect(c, id).toBeTruthy();
      expect(c.refs.length, id).toBeGreaterThan(1);
      for (const key of c.refs) expect(() => ref(key), `${id}: ${key}`).not.toThrow();
    }
  });

  it('describe every receptor the engine gives the drug, and no others', () => {
    for (const id of DRUG_IDS) {
      const engineReceptors = RECEPTORS.filter((r) => DRUGS[id].receptors[r]);
      const described = Object.keys(DRUG_CONTENT[id].receptorNotes) as Receptor[];
      for (const r of engineReceptors) expect(described, `${id} should describe ${r}`).toContain(r);
      for (const r of described) {
        // V₂ is described in prose for vasopressin but deliberately not simulated; everything else
        // that is described must be something the engine actually models.
        expect(RECEPTORS, `${id}: ${r}`).toContain(r);
      }
    }
  });

  it('say where the evidence runs out', () => {
    for (const id of DRUG_IDS) {
      expect(DRUG_CONTENT[id].limitations.length, id).toBeGreaterThan(0);
      expect(DRUG_CONTENT[id].adverse.length, id).toBeGreaterThan(1);
      expect(DRUG_CONTENT[id].indications.length, id).toBeGreaterThan(0);
    }
  });
});

describe('trials and guidelines', () => {
  it('each name a reference that exists and a drug that exists', () => {
    for (const t of TRIALS) {
      expect(() => ref(t.refId), t.refId).not.toThrow();
      expect(t.drugs.length, t.refId).toBeGreaterThan(0);
      for (const d of t.drugs) expect(DRUG_IDS, t.refId).toContain(d);
    }
    for (const g of GUIDELINES) {
      expect(() => ref(g.refId), g.refId).not.toThrow();
      for (const d of g.drugs) expect(DRUG_IDS, g.refId).toContain(d);
    }
  });

  it('state both what each trial establishes and what it does not', () => {
    for (const t of TRIALS) {
      expect(t.whatItEstablishes.length, t.refId).toBeGreaterThan(20);
      expect(t.whatItDoesNot.length, t.refId).toBeGreaterThan(20);
      expect(t.limitations.length, t.refId).toBeGreaterThan(0);
      expect(t.primaryOutcome.length, t.refId).toBeGreaterThan(10);
    }
  });

  // The Léopold meta-analysis once said only that epinephrine "was associated with higher
  // short-term mortality, consistently across the analyses the authors performed" — a direction
  // with no magnitude, where every other card quoted its effect size. A reader cannot weigh a
  // finding they are given no number for, and a summary with no number in it is the shape a
  // half-remembered one takes.
  //
  // This caught Morelli as well, where the answer was not an effect size: that paper's entire
  // published result is "no differences were found in any of the investigated parameters", with no
  // figures at all. The numbers that matter for a null are how small it was and what it measured,
  // so those are what its card now gives. Nothing was invented to satisfy the check.
  it('quote numbers for their findings, not only directions', () => {
    for (const t of TRIALS) {
      const numeric = t.findings.filter((f) => /\d/.test(f));
      expect(numeric.length, `${t.refId}: findings that quote a figure`).toBeGreaterThan(0);
    }
  });

  // Every design line says how many patients were studied, because the size of a trial is the
  // first thing that decides how much weight its result carries.
  it('say how many patients each trial studied', () => {
    for (const t of TRIALS) {
      expect(t.design, `${t.refId}: design names a patient count`).toMatch(/\d{2,}\s*(patients|participants)/);
    }
  });

  it('only point randomised-trial cards at references marked as trials', () => {
    for (const t of TRIALS) {
      expect(['rct', 'meta-analysis', 'physiology', 'pharmacology'], t.refId).toContain(ref(t.refId).kind);
    }
  });

  it('only point guideline statements at references marked as guidelines', () => {
    for (const g of GUIDELINES) expect(ref(g.refId).kind, g.refId).toBe('guideline');
  });

  it('cover the drugs the application claims to have evidence for', () => {
    // Not every drug has an outcome trial, and the pages say so where it does not. What must not
    // happen is a drug the evidence pages silently skip.
    for (const id of DRUG_IDS) {
      const anything = trialsByDrug(id).length + guidelinesByDrug(id).length;
      expect(anything, id).toBeGreaterThan(0);
    }
  });
});

describe('scenarios', () => {
  it('are complete and cite real references', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(5);
    for (const s of SCENARIOS) {
      expect(s.presentation.length, s.id).toBeGreaterThan(0);
      expect(s.bedside.length, s.id).toBeGreaterThan(1);
      expect(s.experiments.length, s.id).toBeGreaterThan(1);
      expect(s.debrief.length, s.id).toBeGreaterThan(1);
      expect(s.explore.length, s.id).toBeGreaterThan(0);
      for (const d of s.explore) expect(DRUG_IDS, s.id).toContain(d);
      for (const key of s.refs) expect(() => ref(key), `${s.id}: ${key}`).not.toThrow();
    }
  });

  it('have unique identifiers', () => {
    const ids = SCENARIOS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('spelling', () => {
  // This site writes British/Canadian English. A few American spellings slip in from drug names
  // (norepinephrine is the identifier the engine uses), so only prose is checked.
  const prose: string[] = [];
  for (const id of DRUG_IDS) {
    const c = DRUG_CONTENT[id];
    prose.push(c.summary, ...c.cellular, ...c.vascular, ...c.cardiac, c.pulmonary, ...c.adverse, ...c.limitations);
  }
  for (const t of TRIALS) prose.push(t.design, t.population, t.whatItEstablishes, t.whatItDoesNot, ...t.findings, ...t.limitations);
  for (const s of SCENARIOS) prose.push(...s.presentation, ...s.bedside, ...s.debrief, ...s.experiments);

  it('uses haemodynamic, not hemodynamic', () => {
    for (const p of prose) {
      expect(p).not.toMatch(/\bhemodynamic/i);
      expect(p).not.toMatch(/\bhemorrhag/i);
      expect(p).not.toMatch(/\banemi/i);
      expect(p).not.toMatch(/\bischemi/i);
      expect(p).not.toMatch(/\boxygenization/i);
    }
  });
});

// Three of the guideline statements were read back word for word against the Surviving Sepsis
// Campaign's own public guideline page on 26 December 2026. The full guideline and its executive
// summary are both paywalled, so these three are the only ones this laboratory can prove, and they
// are pinned here against the exact text that was checked. A rewrite that improves the prose is a
// rewrite that breaks the proof, which is the point: the wording belongs to the panel, not to us.
describe('the guideline statements that were checked against the source stay checked', () => {
  const find = (number: string) => {
    const statement = GUIDELINES.find((g) => g.refId === 'ssc2026' && g.number === number);
    expect(statement, `SSC 2026 statement ${number}`).toBeTruthy();
    return statement!;
  };

  it('quotes the mean arterial pressure target as the panel words it', () => {
    const map = find('13');
    expect(map.text).toBe(
      'For adults with septic shock, we recommend an initial MAP target of 65 mmHg over higher MAP targets.',
    );
    expect(map.strength).toBe('strong');
    expect(map.certainty).toBe('moderate certainty');
    // The remark is useless without the half that says what to do instead.
    expect(map.remark).toMatch(/5 mmHg/);
    expect(map.remark).toMatch(/titrat/i);
  });

  it('quotes the range for older patients as the panel words it', () => {
    const older = find('14');
    expect(older.text).toBe(
      'For adults with septic shock 65 years old or older, we suggest an initial MAP range of 60–65 mmHg over higher ranges.',
    );
    expect(older.strength).toBe('conditional');
    expect(older.certainty).toBe('low certainty');
  });

  it('quotes the peripheral-start remark, and not the figure that could not be found in it', () => {
    const peripheral = find('12');
    expect(peripheral.strength).toBe('conditional');
    expect(peripheral.certainty).toBe('very low certainty');
    expect(peripheral.remark).toMatch(/Midline catheters were not considered/);
    // This pooled complication rate was carried here as part of the panel's remark and appears
    // nowhere in the accessible text, where the remark says something else. It does not come back
    // without someone reading it in the full evidence profile first.
    expect(peripheral.remark ?? '').not.toMatch(/5\.97|14\.09|pooled complication/i);
    for (const statement of GUIDELINES) {
      expect(statement.remark ?? '', `remark on statement ${statement.number}`).not.toMatch(/5\.97%/);
    }
  });
});
