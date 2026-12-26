// The sources sheet.
//
// Every number in this simulator is either a value with a published source, a value fixed by
// requiring the model to reproduce a normal resting circulation, or an assumption we made so the
// model would behave sensibly. The difference matters more than the numbers do, so the sheet is
// generated from the code rather than written beside it: it reads config.ts, pharmacology.ts and
// refs.ts and renders what they actually say. A hand-written sheet drifts from the code within a
// week and then misleads; this one cannot, because this test fails when it does.
//
// Regenerate with:  UPDATE_DOCS=1 npx vitest run v2/tests/sources   (from the repo root)

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CARD, CIRC, EVENTS, FLUID, METAB, NORMAL, REFLEX, RESISTANCE, documentedConstants, type Documented } from '../src/engine/config';
import { DRUGS } from '../src/engine/pharmacology';
import { COUPLING } from '../src/engine/effects';
import { REFS, citation, pubmedUrl } from '../src/content/refs';
import { INSTITUTIONAL_CEILINGS } from '../src/ui/ceilings';
import { DRUG_IDS, RECEPTOR_LABEL, RECEPTORS, type Receptor } from '../src/engine/types';

const PATH = resolve(__dirname, '../docs/sources.md');

const BLURB: Record<string, string> = {
  Circulation: 'Compliances, resistances, elastances, and the pulmonary circulation.',
  Reflexes: 'Gains and time constants of the baroreflex arc.',
  Myocardium: 'Contractility, and myocardial oxygen supply against demand.',
  Metabolism: 'Oxygen delivery, extraction, and lactate.',
  'Fluid, blood and diuretic': 'What a bag of crystalloid, a unit of red cells and a dose of furosemide do.',
  'Consequence events': 'The thresholds at which a titration starts to cost something.',
  Resistances: 'The baseline systemic and pulmonary resistances the normal adult is built around.',
};

function cell(s: string): string {
  return s.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

function constantTable(entries: Array<{ key: string } & Documented>): string[] {
  const rows = ['| Constant | Value | Unit | Certainty | Where it comes from |', '| --- | --- | --- | --- | --- |'];
  for (const c of entries) rows.push(`| \`${c.key}\` | ${c.value} | ${cell(c.unit)} | ${c.certainty} | ${cell(c.note)} |`);
  return rows;
}

function build(): string {
  const out: string[] = [];
  const all = documentedConstants();
  const counts: Record<string, number> = { measured: 0, derived: 0, assumption: 0 };
  for (const c of all) counts[c.certainty]++;
  const order: string[] = [];
  for (const c of all) if (!order.includes(c.group)) order.push(c.group);

  out.push('# PressorLab V2 — sources for every value in the model');
  out.push('');
  out.push(
    'This file is generated from the source code by `v2/tests/sources.test.ts`. Do not edit it by hand: ' +
      'edit the constant, its note or its citation, then regenerate. The test fails if the two disagree.',
  );
  out.push('');
  out.push('This is an educational simulator, not a medical device and not a clinical decision-support system. ' +
    'Nothing below is a dosing recommendation.');
  out.push('');
  out.push('## How to read it');
  out.push('');
  out.push('Every physiological constant carries one of three labels.');
  out.push('');
  out.push(`- **measured** (${counts.measured} constants) — a value with a reasonably well-established range in human physiology. The note names the kind of study it comes from.`);
  out.push(`- **derived** (${counts.derived}) — not measured anywhere. Fixed by requiring the model to reproduce a normal resting circulation; change another constant and this one has to move.`);
  out.push(`- **assumption** (${counts.assumption}) — chosen by us so the model behaves sensibly. The magnitude is not established. These are the numbers to argue with.`);
  out.push('');
  out.push('The receptor parameters in the next section are **not** measured receptor affinities, and are labelled as ' +
    'assumptions throughout the interface for that reason. They are dose–response parameters chosen so that each ' +
    'drug\u2019s receptor profile turns on across its clinical infusion range in the order human studies describe. ' +
    'The coupling gains in section 3, which decide what occupying a receptor actually does, are assumptions in the ' +
    'same sense and for the same reason.');
  out.push('');

  out.push('## 1. Clinical evidence');
  out.push('');
  out.push(
    `Every reference the laboratory cites, ${Object.keys(REFS).length} in all. Each was looked up on PubMed — PMID, ` +
      'title, first author, journal, year, volume, pages and DOI — before it was added, and each was re-checked for ' +
      'errata and retractions in December 2026.',
  );
  out.push('');
  out.push('| Key | Kind | Citation | PubMed | DOI | Correction |');
  out.push('| --- | --- | --- | --- | --- | --- |');
  for (const r of Object.values(REFS)) {
    const corr = r.correction ? `${r.correction.kind}: ${cell(r.correction.citation)}` : '—';
    out.push(
      `| \`${r.id}\` | ${r.kind} | ${cell(citation(r))} | [${r.pmid}](${pubmedUrl(r)}) | ` +
        `${r.doi ? `[${r.doi}](https://doi.org/${r.doi})` : '—'} | ${corr} |`,
    );
  }
  out.push('');

  out.push('## 2. Drugs: dose–response, dosing conventions and concentrations');
  out.push('');
  for (const id of DRUG_IDS) {
    const d = DRUGS[id];
    out.push(`### ${d.name}${d.altName ? ` (${d.altName})` : ''}`);
    out.push('');
    out.push('| Receptor | Emax | EC50 (' + d.doseUnit + ') | Hill |');
    out.push('| --- | --- | --- | --- |');
    for (const r of RECEPTORS as readonly Receptor[]) {
      const dr = d.receptors[r];
      if (dr) out.push(`| ${RECEPTOR_LABEL[r]} | ${dr.emax} | ${dr.ec50} | ${dr.hill} |`);
    }
    out.push('');
    out.push(`- Engine dose unit: ${d.doseUnit}. Range 0–${d.doseRange.max}, step ${Number(d.doseRange.step.toPrecision(6))}, typical start ${d.doseRange.typicalStart}.`);
    if (d.doseRange.rangeNote) out.push(`- Ceiling: ${cell(d.doseRange.rangeNote)}`);
    const inst = INSTITUTIONAL_CEILINGS[id];
    out.push(
      inst
        ? `- Institutional ceiling: ${inst.max} ${d.doseUnit} — ${cell(inst.institution)}, ${cell(inst.source)}, signed off by ${cell(inst.reviewedBy)} on ${inst.reviewedOn}.`
        : '- Institutional ceiling: **none recorded**. The wider teaching range is shown instead, and the interface says so.',
    );
    out.push(`- Concentrations offered: ${d.concentrations.map((c) => cell(c.label)).join('; ')}. All configurable; no institution\u2019s standard concentration is presented as universal.`);
    out.push(`- Pharmacokinetics: plasma time constant ${d.pk.plasmaTau} min, effect-site ke0 ${d.pk.ke0}/min, renal clearance fraction ${d.pk.renalFraction}. ${cell(d.pk.note)}`);
    if (d.loading) out.push(`- Loading dose: ${d.loading.mcgPerKg} mcg/kg over ${d.loading.overMinutes} min. ${cell(d.loading.note)}`);
    out.push('');
  }

  // The coupling gains were missing from this sheet until they were noticed: a reader who wanted to
  // know where 0.35 for the coronary bed came from had to open effects.ts to find the three papers
  // behind it. They are the other half of the pharmacology — the dose–response tables above say how
  // much of a receptor a dose occupies, and these say what occupying it does — so they belong here.
  out.push('## 3. Receptor coupling: what occupying a receptor does');
  out.push('');
  out.push(
    'A drug in this model writes no haemodynamic value. It produces receptor occupancy, and occupancy acts ' +
      'only on the properties below, which are the same properties the physiology laboratory exposes as sliders. ' +
      'The gains are the whole of that link: a gain of 1.4 means full occupancy of that receptor multiplies the ' +
      'property by about 2.4, and a negative gain opposes it. They are **assumptions** — chosen so that each drug ' +
      'reproduces the direction and the rough size of effect that human studies describe — and the notes say what ' +
      'each was chosen against and where it is uncertain.',
  );
  out.push('');
  const receptorCols = RECEPTORS as readonly Receptor[];
  out.push(`| Property | ${receptorCols.map((r) => RECEPTOR_LABEL[r]).join(' | ')} |`);
  out.push(`| --- | ${receptorCols.map(() => '---').join(' | ')} |`);
  for (const [key, term] of Object.entries(COUPLING)) {
    const cells = receptorCols.map((r) => {
      const g = term.gains[r];
      return g === undefined || g === 0 ? '—' : String(g);
    });
    out.push(`| ${cell(term.label)} (\`${key}\`) | ${cells.join(' | ')} |`);
  }
  out.push('');
  for (const [key, term] of Object.entries(COUPLING)) {
    out.push(`**${cell(term.label)}** (\`${key}\`) — ${cell(term.note)}`);
    out.push('');
  }

  out.push('## 4. Physiological constants');
  out.push('');
  out.push(`All ${all.length} of them, exactly as the \`What the model assumes\` panel in the application lists them.`);
  out.push('');
  for (const group of order) {
    out.push(`### ${group}`);
    out.push('');
    if (BLURB[group]) {
      out.push(BLURB[group]);
      out.push('');
    }
    out.push(...constantTable(all.filter((c) => c.group === group)));
    out.push('');
  }

  out.push('### The default adult');
  out.push('');
  out.push('| Parameter | Value |');
  out.push('| --- | --- |');
  for (const [k, v] of Object.entries(NORMAL)) out.push(`| \`${k}\` | ${typeof v === 'number' ? v : cell(String(v))} |`);
  out.push('');

  out.push('## 5. What has no source');
  out.push('');
  out.push('Stated plainly, because a teaching tool that hides this is worse than one with gaps:');
  out.push('');
  out.push('- No institutional dose ceiling has been sourced for any drug. The table in `v2/src/ui/ceilings.ts` is empty on purpose, and stays empty until the maxima are read off the monographs and order sets of a named institution and signed off by a named reviewer.');
  out.push('- Vasopressin\u2019s 2.4 units/h ceiling was set on the instruction of this project\u2019s clinical author. It is the project\u2019s teaching ceiling, not any institution\u2019s policy.');
  out.push('- The content has a named author, clinical reviewer and review date in `v2/src/content/provenance.ts`. They are still empty, so the footer says the content is not clinically reviewed.');
  out.push('- Receptor parameters are dose–response shapes, not measured affinities or occupancies.');
  out.push('- Every constant labelled `assumption` above is ours. The note says what it was chosen to achieve.');
  out.push('');
  return out.join('\n');
}

describe('sources sheet', () => {
  it('lists every documented constant group', () => {
    // documentedConstants() is what both the application panel and this sheet read, so a new group
    // that is not wired into it is invisible in both places. This counts the Documented values in
    // every exported group and insists the flattened list accounts for all of them.
    const groups = [CIRC, REFLEX, CARD, METAB, FLUID, EVENTS, RESISTANCE] as Array<Record<string, unknown>>;
    const declared = groups.reduce(
      (n, g) => n + Object.values(g).filter((v) => v && typeof v === 'object' && 'certainty' in (v as object)).length,
      0,
    );
    expect(documentedConstants().length).toBe(declared);
  });

  // The sheet is only as honest as its coverage. A coupling term added to effects.ts without a note
  // would render as an empty cell in the table and tell the reader nothing, and one added after this
  // section was written would be absent from the sheet entirely while still steering every drug.
  it('documents every receptor coupling term', () => {
    const terms = Object.entries(COUPLING);
    expect(terms.length, 'coupling terms').toBeGreaterThan(0);
    for (const [key, term] of terms) {
      expect(term.label, `${key}: label`).toBeTruthy();
      expect(term.note.length, `${key}: note is substantive`).toBeGreaterThan(80);
      const used = Object.values(term.gains).filter((g) => g !== 0);
      expect(used.length, `${key}: at least one receptor acts on it`).toBeGreaterThan(0);
    }
  });

  it('puts every coupling term in the sheet', () => {
    const made = build();
    for (const [key, term] of Object.entries(COUPLING)) {
      expect(made, `${key} appears in the sheet`).toContain(`\`${key}\``);
      expect(made, `${key}'s note appears in the sheet`).toContain(cell(term.note).slice(0, 60));
    }
  });

  it('matches the code it is generated from', () => {
    const made = build();
    if (process.env.UPDATE_DOCS === '1') {
      writeFileSync(PATH, made);
      return;
    }
    expect(existsSync(PATH), 'v2/docs/sources.md is missing; regenerate with UPDATE_DOCS=1').toBe(true);
    expect(readFileSync(PATH, 'utf8')).toBe(made);
  });
});
