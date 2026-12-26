// The content's own claims about itself.

import { describe, expect, it } from 'vitest';
import { CHANGELOG, PROVENANCE } from '../src/content/provenance';
import { REFS } from '../src/content/refs';
import { documentedConstants } from '../src/engine/config';

describe('provenance', () => {
  it('names a reviewer and a review date together, or neither', () => {
    expect(PROVENANCE.reviewer === null).toBe(PROVENANCE.reviewedOn === null);
    if (PROVENANCE.reviewer) {
      expect(PROVENANCE.reviewer.name.length).toBeGreaterThan(2);
      expect(PROVENANCE.reviewer.role.length).toBeGreaterThan(2);
      expect(PROVENANCE.reviewedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('has a changelog whose newest entry is the current version', () => {
    expect(CHANGELOG.length).toBeGreaterThan(0);
    expect(CHANGELOG[0].version).toBe(PROVENANCE.version);
    for (const e of CHANGELOG) {
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.changes.length).toBeGreaterThan(0);
      for (const c of e.changes) expect(c.length).toBeGreaterThan(20);
    }
  });

  it('keeps every correction entry well formed', () => {
    for (const [id, ref] of Object.entries(REFS)) {
      if (!ref.correction) continue;
      expect(['erratum', 'retraction', 'expression of concern'], id).toContain(ref.correction.kind);
      expect(ref.correction.citation.length, id).toBeGreaterThan(20);
      if (ref.correction.pmid) expect(ref.correction.pmid, id).toMatch(/^\d{7,9}$/);
    }
  });
});

// How many of the engine's constants can actually be checked by a reader.
//
// Eighty constants carry a certainty label. Nineteen said "measured", and when I went through
// them only two named a source, which means the label was asserting something the reader had no
// way to test. One of those nineteen turned out to disagree with the measurement it implied: the
// critical oxygen delivery index carried the pooled-data figure that Ronco set out to correct, and
// is now labelled an assumption with the discrepancy written into its note.
//
// What "cited" means here is narrower than it sounds, and the distinction has mattered twice. It
// means the note names a source a reader can go and check, not that the number has been proven from
// it. Two of the cited notes say in so many words that the figure beside them has not been traced to
// the paper they name: the unstressed fraction cites Rothe's review as the place the concept is set
// out while admitting the 70% is convention, and the lymphatic ceiling cites Brigham for what lung
// lymph flow does under endotoxin while stating plainly that 8 mL/min is nobody's measurement. A
// note that cites and then disclaims is more use than a bare "measured", which is why those count,
// but the count is a measure of traceability and not of truth.
//
// This is a ratchet, not a target. It fails if the number of uncited "measured" constants goes up,
// so a new constant cannot quietly claim to be measured without saying by whom, and it fails if
// the number goes down without the bound being moved, so working through the backlog is recorded
// rather than silently absorbed. Lower the bound when you cite one.
describe('a constant that claims to be measured should say by whom', () => {
  const UNCITED_MEASURED_ALLOWED = 12;

  const measured = () =>
    documentedConstants().filter((c) => (c as { certainty?: string }).certainty === 'measured');
  const namesASource = (note: string | undefined) => /\b(19|20)\d{2}\b/.test(note ?? '');

  it('has no more uncited measured constants than the agreed bound', () => {
    const uncited = measured().filter((c) => !namesASource(c.note));
    expect(
      uncited.length,
      `uncited: ${uncited.map((c) => `${c.group}.${c.key}`).join(', ')}`,
    ).toBeLessThanOrEqual(UNCITED_MEASURED_ALLOWED);
  });

  it('records progress rather than absorbing it, so the bound tracks the backlog', () => {
    const uncited = measured().filter((c) => !namesASource(c.note));
    expect(
      uncited.length,
      'a citation was added without lowering UNCITED_MEASURED_ALLOWED to match',
    ).toBe(UNCITED_MEASURED_ALLOWED);
  });

  it('keeps the constants that are cited, cited', () => {
    const cited = measured().filter((c) => namesASource(c.note));
    expect(cited.length, 'constants whose note names a source').toBeGreaterThanOrEqual(4);
    for (const c of cited) {
      expect((c.note ?? '').length, `${c.group}.${c.key} note`).toBeGreaterThan(40);
    }
  });
});
