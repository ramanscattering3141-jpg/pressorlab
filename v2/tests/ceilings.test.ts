// Dose ceilings. The point of these tests is to stop an unsourced number becoming policy.

import { describe, expect, it } from 'vitest';
import { DRUGS } from '../src/engine/pharmacology';
import { DRUG_IDS } from '../src/engine/types';
import { aboveInstitutionalCeiling, activeCeiling, INSTITUTIONAL_CEILINGS } from '../src/ui/ceilings';

describe('dose ceilings', () => {
  it('records an institution, a source and a reviewer for every ceiling it carries', () => {
    for (const [id, c] of Object.entries(INSTITUTIONAL_CEILINGS)) {
      expect(c, id).toBeDefined();
      expect(c!.institution.length, id).toBeGreaterThan(2);
      expect(c!.source.length, id).toBeGreaterThan(10);
      expect(c!.reviewedBy.length, id).toBeGreaterThan(2);
      expect(c!.reviewedOn, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(c!.max, id).toBeGreaterThan(0);
    }
  });

  it('falls back to the educational range while no ceiling is recorded', () => {
    for (const id of DRUG_IDS) {
      const drug = DRUGS[id];
      if (INSTITUTIONAL_CEILINGS[id]) continue;
      expect(activeCeiling(drug, false), id).toBe(drug.doseRange.max);
      expect(activeCeiling(drug, true), id).toBe(drug.doseRange.max);
      expect(aboveInstitutionalCeiling(drug, drug.doseRange.max * 10), id).toBe(false);
    }
  });

  it('defaults to the institutional ceiling and opens up only with the extended range', () => {
    for (const id of DRUG_IDS) {
      const drug = DRUGS[id];
      const c = INSTITUTIONAL_CEILINGS[id];
      if (!c) continue;
      expect(activeCeiling(drug, false), id).toBeLessThanOrEqual(c.max);
      expect(activeCeiling(drug, true), id).toBe(drug.doseRange.max);
    }
  });
});
