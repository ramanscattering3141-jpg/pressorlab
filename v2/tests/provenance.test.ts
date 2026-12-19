// The content's own claims about itself.

import { describe, expect, it } from 'vitest';
import { CHANGELOG, PROVENANCE } from '../src/content/provenance';
import { REFS } from '../src/content/refs';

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
