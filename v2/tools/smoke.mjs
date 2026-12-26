// Headless smoke test: visits every route, at desktop and phone width, with the
// simulation clock running. Fails on any console error or page error, a missing <h1>, horizontal
// overflow at phone width, camelCase SVG attributes (Preact without compat writes them literally, so
// the browser ignores them), internal links to routes that do not exist, and any NaN rendered into
// the monitor.
// Usage: node tools/smoke.mjs            (runs a dev server)
//        node tools/smoke.mjs dist       (previews a built site)
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';
import { createServer, preview } from 'vite';

const root = resolve(import.meta.dirname, '../..');
const dist = process.argv[2] ? resolve(process.argv[2]) : null;

const routes = ['/', '/cases', '/sandbox', '/compare', '/evidence', '/model', '/about'];
const states = [
  ...routes,
  '/cases?case=septic',
  '/cases?case=cardiogenic',
  '/cases?case=rvfailure',
  '/cases?case=haemorrhage',
  '/cases?case=anaphylaxis',
  '/cases?case=embolism',
  '/cases?case=mixed',
  '/evidence?drug=norepinephrine',
  '/evidence?drug=vasopressin',
  '/evidence?drug=milrinone',
  '/evidence?drug=phenylephrine',
  '/evidence?drug=dobutamine',
  '/evidence?drug=epinephrine',
];
const known = new Set(routes);

const CAMEL_OK = ['viewBox', 'preserveAspectRatio', 'markerWidth', 'markerHeight', 'markerUnits', 'refX', 'refY', 'gradientUnits', 'gradientTransform', 'patternUnits', 'stdDeviation', 'clipPathUnits', 'textLength', 'lengthAdjust', 'startOffset', 'pathLength', 'attributeName', 'repeatCount', 'keyTimes', 'calcMode'];

const port = 4179;
const server = dist
  ? await preview({ build: { outDir: dist }, preview: { port, strictPort: true }, logLevel: 'silent' })
  : await createServer({ root, server: { port, strictPort: true }, logLevel: 'silent' });
if (!dist) await server.listen();
const base = `http://localhost:${port}/v2/`;

const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium
  .launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args })
  .catch(() => chromium.launch({ args }));

let failures = 0;
let visited = 0;
for (const [w, h, label] of [
  [1400, 1000, 'desktop'],
  [768, 1024, 'tablet'],
  [375, 812, 'phone'],
]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.addInitScript(() => {
    window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes');
  });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  for (const s of states) {
    errors.length = 0;
    await page.goto(`${base}#${s}`);
    await page.waitForFunction(() => !!document.querySelector('h1'), null, { timeout: 15000 }).catch(() => {});
    // Let the clock run so the trends and the waveform fill in.
    await page.waitForTimeout(700);
    visited++;
    const r = await page.evaluate((ok) => {
      const allowed = new Set(ok);
      const camel = new Set();
      for (const el of document.querySelectorAll('svg, svg *'))
        for (const a of el.getAttributeNames()) if (/[A-Z]/.test(a) && !allowed.has(a)) camel.add(`${el.tagName}[${a}]`);
      const text = document.body.innerText;
      return {
        h1: document.querySelector('h1')?.textContent ?? null,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        camel: [...camel],
        nan: /\bNaN\b|\bInfinity\b|undefined /.test(text),
        // A monitor label clipped to an ellipsis is a channel the learner cannot name.
        clipped: [...document.querySelectorAll('.vital .label')]
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.textContent),
        links: [...document.querySelectorAll('a[href^="#/"]')].map((a) => a.getAttribute('href')),
      };
    }, CAMEL_OK);
    const dead = [...new Set(r.links.filter((l) => !known.has(l.slice(1).split('?')[0])))];
    // This read `label === 'mobile'` against labels of desktop, tablet and phone, so the check
    // for sideways scroll never ran at any width and a ten-pixel overflow of the case page went
    // through the suite unnoticed. Nothing here should scroll sideways at any of the three.
    const bad =
      errors.length || !r.h1 || r.overflow > 1 || r.camel.length || dead.length || r.nan || r.clipped.length;
    if (bad) {
      failures++;
      console.log(`✗ [${label}] #${s}`, { errors: [...errors], h1: r.h1, overflow: r.overflow, camel: r.camel, dead, nan: r.nan, clipped: r.clipped });
    }
  }
  await page.close();
}

// One interaction pass: load a scenario, start noradrenaline, change the concentration, read the dose.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=septic`);
  await page.getByRole('button', { name: /Start the clock/ }).click();
  await page.waitForTimeout(400);
  const pump = page.locator('.pump', { hasText: 'Norepinephrine' }).first();
  await pump.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(1200);
  const doseBefore = await pump.locator('.dose-readout').innerText();
  // Same delivered dose, different bag: the rate must change and the dose must not.
  await pump.locator('select').selectOption({ index: 1 });
  await page.waitForTimeout(300);
  const doseAfter = await pump.locator('.dose-readout').innerText();
  const map = await page.locator('.vital', { hasText: 'MAP' }).locator('.value').innerText();
  const mech = await page.locator('.mech').innerText();
  const ok =
    doseBefore.split(' ')[0] === doseAfter.split(' ')[0] &&
    Number.parseFloat(map) > 0 &&
    /receptor/i.test(mech) &&
    errors.length === 0;
  if (!ok) {
    failures++;
    console.log('✗ [interaction]', { doseBefore, doseAfter, map, errors, mechLength: mech.length });
  } else {
    console.log(`✓ [interaction] septic shock, noradrenaline running, dose ${doseAfter.trim()}, MAP ${map}`);
  }
  await page.close();
}

// Typing a dose. The box is the way a dose is actually entered, so it gets its own pass: type a
// number into noradrenaline, and type one into vasopressin, which is shown in units/h while the
// engine holds units/min — the conversion is the part that can silently be wrong.
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=septic`);
  await page.getByRole('button', { name: /Start the clock/ }).click();
  await page.waitForTimeout(400);
  // The monitor is pinned across the top half of a phone screen, so a control has to be brought
  // into the bottom half before it can be tapped — which is what scrolling with a thumb does.
  const bring = async (loc) => {
    await loc.evaluate((el) => {
      const r = el.getBoundingClientRect();
      window.scrollBy({ top: r.top - window.innerHeight * 0.72 });
    });
    await page.waitForTimeout(150);
  };
  const others = page.locator('details.other-drugs summary');
  if (await others.count()) {
    // The monitor is pinned to the top on a phone, so a tap target has to be brought into the part
    // of the screen below it before it can be clicked — which is what scrolling with a thumb does.
    await bring(others.first());
    await others.first().click();
  }
  const typeInto = async (name, value) => {
    const pump = page.locator('.pump').filter({ has: page.locator('.name', { hasText: name }) }).first();
    const start = pump.getByRole('button', { name: 'Start' });
    if (await start.count()) {
      await bring(start);
      await start.click();
    }
    const box = pump.locator('input.dose-entry');
    await bring(box);
    // No settling pause before typing, on purpose: the panel re-renders on every tick, and a dose
    // typed into it must survive those re-renders rather than being replaced mid-entry.
    await box.fill(String(value));
    await box.press('Enter');
    await box.blur();
    await page.waitForTimeout(600);
    return {
      typed: await box.inputValue(),
      readout: (await pump.locator('.dose-readout').innerText()).replace(/\s+/g, ' ').trim(),
      rate: Number.parseFloat(await pump.locator('input[type=number][id^=rate]').inputValue()),
    };
  };
  const ne = await typeInto(/^Norepinephrine$/, 12);
  const vaso = await typeInto(/^Vasopressin$/, 2.4);
  // Over the ceiling must be clamped to it, not accepted and not ignored.
  const over = await typeInto(/^Vasopressin$/, 9);
  const map = Number.parseFloat(await page.locator('.vital', { hasText: 'MAP' }).locator('.value').innerText());
  const ok =
    ne.typed === '12' &&
    /\b12 mcg\/min/.test(ne.readout) &&
    vaso.typed === '2.4' &&
    /2\.40 units\/h/.test(vaso.readout) &&
    /0\.040 units\/min/.test(vaso.readout) &&
    Math.abs(vaso.rate - 6) < 0.05 &&
    over.typed === '2.4' &&
    map > 0 &&
    errors.length === 0;
  if (!ok) {
    failures++;
    console.log('✗ [typed dose]', { ne, vaso, over, map, errors });
  } else {
    console.log(`✓ [typed dose] NE ${ne.readout} · vasopressin ${vaso.readout} at ${vaso.rate} mL/h, 9 U/h clamped to 2.4`);
  }
  await page.close();
}

// Transfusion in the haemorrhage case: the pressure and the haemoglobin both have to move, and
// they have to move over the minutes the bag takes rather than the instant the button is pressed.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=haemorrhage`);
  await page.getByRole('button', { name: /Start the clock/ }).click();
  await page.waitForTimeout(600);
  const mapOf = async () =>
    Number.parseFloat(await page.locator('.vital', { hasText: 'MAP' }).locator('.value').innerText());
  const before = await mapOf();
  await page.getByRole('button', { name: /1 unit over 15 min \(rapid/ }).click();
  await page.waitForTimeout(300);
  const runningLine = await page.locator('.running-actions').innerText();
  await page.getByRole('button', { name: '+15' }).click();
  await page.waitForTimeout(900);
  const after = await mapOf();
  const totals = await page.locator('.actions-panel table').innerText();
  const ok = after > before && /still to go/.test(runningLine) && /1 unit/.test(totals) && errors.length === 0;
  if (!ok) {
    failures++;
    console.log('✗ [transfusion]', { before, after, runningLine, totals, errors });
  } else {
    console.log(`✓ [transfusion] 1 unit over 15 min, MAP ${before} → ${after}`);
  }
  await page.close();
}

// Reload in the middle of a case. The session is saved to local storage and restored, and the
// debrief is built from the log and the alarm history, so both have to come back. The alarm
// history was the one that did not: it was not in the saved shape at all, so a reload emptied the
// table under a heading that says every alarm this patient set off.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=cardiogenic`);
  await page.getByRole('button', { name: /Start the clock/ }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: '+15' }).click();
  await page.waitForTimeout(1200);
  const alarmRows = async () => {
    await page.getByRole('button', { name: /Debrief/ }).first().click();
    await page.waitForTimeout(600);
    return page.locator('table').filter({ hasText: 'CHANNEL' }).locator('tbody tr').count();
  };
  const before = await alarmRows();
  // The page saves on the way out; dispatching the same event the store listens for is what a tab
  // switch does.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(300);
  const stored = await page.evaluate(() => JSON.parse(window.localStorage.getItem('pressorlab-v2-session') || 'null'));
  await page.reload();
  await page.waitForTimeout(1200);
  const after = await alarmRows();
  const clock = await page.locator('.transport').innerText().catch(() => '');
  const ok = before > 0 && after === before && stored && stored.alarms.length === before && errors.length === 0;
  if (!ok) {
    failures++;
    console.log('✗ [resume]', { before, after, storedAlarms: stored && stored.alarms.length, clock: clock.slice(0, 20), errors });
  } else {
    console.log(`✓ [resume] ${before} alarm episodes survived a reload, and so did the log`);
  }
  await page.close();
}

// Consequence events: hold adrenaline in a septic patient and the rhythm changes, the monitor
// says so, the log records it and the debrief explains what it cost.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=septic`);
  await page.getByRole('button', { name: /Start the clock/ }).click();
  await page.waitForTimeout(400);
  const pump = page
    .locator('.pump')
    .filter({ has: page.locator('.name', { hasText: /^Epinephrine$/ }) })
    .first();
  await pump.scrollIntoViewIfNeeded();
  await pump.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(300);
  // The dose control works in the unit on the chart, which is mcg/min by default: 40 mcg/min into
  // an 80 kg patient is 0.5 mcg/kg/min.
  await pump.locator('input.dose-entry').fill('40');
  await pump.locator('input.dose-entry').blur();
  await page.waitForTimeout(300);
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: '+15' }).click();
    await page.waitForTimeout(900);
  }
  const risks = await page.locator('.risk-row').innerText();
  const log = await page.locator('.log').innerText();
  await page.getByRole('button', { name: /Debrief/ }).first().click();
  await page.waitForTimeout(500);
  const debrief = await page.locator('main').innerText();
  // A debrief is a narrative, so what you did has to read forwards even though the live log
  // beside the monitor reads newest-first.
  const stamps = (await page.locator('.debrief .log .log-entry .mono').allInnerTexts()).map((t) => {
    const [m, sec] = t.trim().split(':').map(Number);
    return m * 60 + sec;
  });
  const forwards = stamps.every((v, i) => i === 0 || v >= stamps[i - 1]);
  const ok =
    /fibrillation/i.test(risks) &&
    /fibrillation/i.test(log) &&
    /filling/i.test(debrief) &&
    stamps.length > 1 &&
    forwards &&
    errors.length === 0;
  if (!ok) {
    failures++;
    console.log('✗ [events]', { risks, log: log.slice(0, 300), stamps, forwards, errors });
  } else {
    console.log(`✓ [events] adrenaline held in septic shock converts the rhythm, logged and debriefed in time order (${stamps.length} entries)`);
  }
  await page.close();
}

// The alarm log and the silence button: silencing changes the colours and nothing else.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=septic`);
  await page.getByRole('button', { name: /Start the clock/ }).click();
  await page.waitForTimeout(1500);
  const mapBefore = await page.locator('.vital', { hasText: 'MAP' }).locator('.value').innerText();
  await page.getByRole('button', { name: /Silence alarms/ }).click();
  await page.waitForTimeout(300);
  const silenced = await page.locator('.monitor.silenced').count();
  const mapAfter = await page.locator('.vital', { hasText: 'MAP' }).locator('.value').innerText();
  await page.getByRole('button', { name: /Debrief/ }).first().click();
  await page.waitForTimeout(400);
  const debrief = await page.locator('main').innerText();
  const ok = silenced === 1 && mapBefore === mapAfter && /alarm this patient set off/i.test(debrief) && errors.length === 0;
  if (!ok) {
    failures++;
    console.log('✗ [alarms]', { silenced, mapBefore, mapAfter, hasLog: /alarm this patient set off/i.test(debrief), errors });
  } else {
    console.log('✓ [alarms] silence changes the colours only, and every crossing is in the debrief');
  }
  await page.close();
}

// The comparison page: the inputs are editable and the result follows them.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/compare`);
  await page.getByRole('button', { name: /Run comparison/ }).click();
  await page.waitForTimeout(800);
  const readCo = async () =>
    Number.parseFloat(
      (await page.locator('table.data tbody tr', { hasText: 'Cardiac output' }).locator('td').nth(2).innerText()).trim(),
    );
  const before = await readCo();
  // Halve the left ventricle and run it again: every column has to move.
  const lv = page.locator('.patient-field', { hasText: 'LV contractility' }).locator('input');
  await lv.fill('1.0');
  const stale = await page.locator('.warn-text').count();
  await page.getByRole('button', { name: /Run comparison/ }).click();
  await page.waitForTimeout(800);
  const after = await readCo();
  const staleGone = await page.locator('.warn-text').count();
  // Columns follow the order the drugs are listed in, whatever order they were clicked in. Turn
  // adrenaline off and on and its column must come back where it was, not at the end.
  const results = page.locator('table.data').filter({ hasText: 'Cardiac output' }).first();
  const order = async () => (await results.locator('thead th').allInnerTexts()).slice(2).map((t) => t.split('\n')[0].trim());
  const orderBefore = await order();
  const epi = page.locator('.compare-drug button[aria-pressed]', { hasText: /^Epi$/ }).first();
  await epi.click();
  await page.waitForTimeout(100);
  await epi.click();
  await page.getByRole('button', { name: /Run comparison/ }).click();
  await page.waitForTimeout(800);
  const orderAfter = await order();
  const sameOrder = orderBefore.length > 1 && orderBefore.join('|') === orderAfter.join('|');
  const ok =
    Number.isFinite(before) && after < before && stale === 1 && staleGone === 0 && sameOrder && errors.length === 0;
  if (!ok) {
    failures++;
    console.log('✗ [compare]', { before, after, stale, staleGone, orderBefore, orderAfter, errors });
  } else {
    console.log(`✓ [compare] editing the ventricle moved the table, CO ${before} → ${after}; columns stayed ${orderAfter.join(', ')}`);
  }
  await page.close();
}

// The arterial trace toggle: it hides the trace, keeps the numbers, and survives a reload.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=septic`);
  await page.getByRole('button', { name: /Start the clock/ }).click();
  await page.waitForTimeout(600);
  const shown = await page.locator('.waveform').count();
  await page.getByRole('button', { name: /art line/ }).first().click();
  await page.waitForTimeout(300);
  const hidden = await page.locator('.waveform').count();
  const mapStill = await page.locator('.vital', { hasText: 'MAP' }).locator('.value').innerText();
  await page.reload();
  await page.waitForTimeout(800);
  const afterReload = await page.locator('.waveform').count();
  // Two traces now: the arterial line and the plethysmograph, hidden and shown together.
  const ok = shown === 2 && hidden === 0 && afterReload === 0 && Number.parseFloat(mapStill) > 0 && errors.length === 0;
  if (!ok) {
    failures++;
    console.log('✗ [art line toggle]', { shown, hidden, afterReload, mapStill, errors });
  } else {
    console.log('✓ [art line toggle] trace hidden, numbers unaffected, setting persisted');
  }
  await page.close();
}


// The clock must only move while somebody is watching the monitor. Walk off to the evidence page
// mid-case and the patient has to be exactly where you left them when you come back.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=septic`);
  await page.getByRole('button', { name: /Start the clock/ }).click();
  await page.waitForTimeout(2500);
  const before = await page.locator('.transport-clock').innerText();
  await page.goto(`${base}#/evidence`);
  await page.waitForTimeout(4000);
  await page.goto(`${base}#/cases?case=septic`);
  await page.waitForTimeout(500);
  const back = await page.locator('.transport-clock').innerText();
  await page.waitForTimeout(2500);
  const after = await page.locator('.transport-clock').innerText();
  const secs = (t) => {
    const [m, s] = t.trim().split(':').map(Number);
    return m * 60 + s;
  };
  const held = Math.abs(secs(back) - secs(before)) <= 5; // the moment of re-render, nothing more
  const resumed = secs(after) > secs(back) + 5;
  if (!held || !resumed || errors.length) {
    failures++;
    console.log('\u2717 [attention]', { before, back, after, held, resumed, errors });
  } else {
    console.log(`\u2713 [attention] clock held at ${before.trim()} while off the page, and resumed to ${after.trim()}`);
  }
  await page.close();
}


// The page list above never reaches a case's Manage stage, which is where the monitor, the pumps
// and the transport all land at once — and it is the page that acquired ten pixels of sideways
// scroll at 375 pt without the suite noticing. Every case, at the narrowest phone we design for.
{
  for (const w of [360, 375]) {
    const page = await browser.newPage({ viewport: { width: w, height: 812 } });
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
    const wide = [];
    for (const id of ['septic', 'cardiogenic', 'rvfailure', 'haemorrhage', 'mixed']) {
      await page.goto(`${base}#/cases?case=${id}`);
      // A case already in the saved session opens on Manage, so the admission button may not be
      // there at all; the Manage tab admits the patient either way.
      await page.getByRole('button', { name: /Manage/ }).first().click();
      await page.waitForTimeout(700);
      // Open everything that can be opened: a disclosure is where a wide child usually hides.
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
      await page.waitForTimeout(250);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 1) wide.push(`${id} +${over}`);
    }
    if (wide.length || errors.length) {
      failures++;
      console.log(`\u2717 [manage width ${w}]`, { wide, errors });
    } else {
      console.log(`\u2713 [manage width ${w}] all five cases managed with no sideways scroll, disclosures open`);
    }
    await page.close();
  }
}


// The dose slider from the keyboard. Its track has a thousand positions so a square-law mapping
// can reach every dose; without explicit key handling each arrow press would move a thousandth of
// the range, which at the bottom of the track is less than the drug's own step.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=septic`);
  await page.getByRole('button', { name: /Start the clock/ }).click();
  await page.waitForTimeout(500);
  const pump = page.locator('.pump', { hasText: 'Norepinephrine' }).first();
  await pump.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(600);
  const slider = pump.locator('.dose-slider');
  const box = pump.locator('.dose-entry');
  const read = async () => Number(await box.inputValue());
  await slider.focus();
  const start = await read();
  for (let i = 0; i < 3; i++) {
    await slider.press('ArrowRight');
    await page.waitForTimeout(90);
  }
  const arrowed = await read();
  await slider.press('End');
  await page.waitForTimeout(150);
  const ended = await read();
  await slider.press('Home');
  await page.waitForTimeout(150);
  const homed = await read();
  // Three steps of 0.01 mcg/kg/min on an 80 kg patient is 2.4 mcg/min.
  const ok = Math.abs(arrowed - start - 2.4) < 0.05 && ended === 160 && homed === 0 && !errors.length;
  if (!ok) {
    failures++;
    console.log('\u2717 [slider keys]', { start, arrowed, ended, homed, errors });
  } else {
    console.log(`\u2713 [slider keys] three arrows ${start} \u2192 ${arrowed} mcg/min, End ${ended}, Home ${homed}`);
  }
  await page.close();
}

// Every warning once. The mechanism card used to print the explanation's copy of the warnings
// underneath its own, in a different colour, so each finding appeared twice as two findings.
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=cardiogenic`);
  await page.getByRole('button', { name: /Start the clock/ }).click();
  await page.waitForTimeout(400);
  const pump = page.locator('.pump', { hasText: 'Dobutamine' }).first();
  await pump.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(2500);
  const alerts = await page.locator('.mech .alert').allInnerTexts();
  const seen = new Set();
  const dupes = alerts.filter((a) => (seen.has(a.trim()) ? true : (seen.add(a.trim()), false)));
  if (dupes.length || !alerts.length || errors.length) {
    failures++;
    console.log('\u2717 [mechanism warnings]', { alerts: alerts.length, dupes, errors });
  } else {
    console.log(`\u2713 [mechanism warnings] ${alerts.length} shown, none repeated`);
  }
  await page.close();
}

// Starting a pump on a phone. The monitor is sticky and takes up to half the screen there, so a
// control is reachable only once the page has been scrolled far enough to clear it. This pass does
// what a thumb does: scroll the pump into view, scroll on past the sticky block, then press.
{
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=septic`);
  await page.getByRole('button', { name: /Start the clock/ }).click();
  await page.waitForTimeout(400);
  const pump = page.locator('.pump', { hasText: 'Norepinephrine' }).first();
  const start = pump.getByRole('button', { name: 'Start' });
  await start.scrollIntoViewIfNeeded();
  const clear = async (el) => {
    // Nudge the page until the control sits below the sticky monitor, as a reader would.
    for (let i = 0; i < 12; i++) {
      const gap = await el.evaluate((node) => {
        const pin = document.querySelector('.pinned');
        const under = pin ? pin.getBoundingClientRect().bottom : 0;
        return node.getBoundingClientRect().top - under;
      });
      if (gap > 4) return true;
      await page.mouse.wheel(0, -60);
      await page.waitForTimeout(60);
    }
    return false;
  };
  let reachable = await clear(start);
  // A control that cannot be pressed is the finding, not a crash: catch it and report it.
  if (reachable) {
    try {
      await start.click({ timeout: 5000 });
    } catch {
      reachable = false;
    }
  }
  await page.waitForTimeout(600);
  const running = await pump.getByRole('button', { name: 'Stop' }).count();
  const entry = pump.locator('.dose-entry');
  let dose = NaN;
  if (reachable) {
    await entry.fill('12');
    await entry.press('Enter');
    await page.waitForTimeout(400);
    dose = Number(await entry.inputValue());
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  const ok = reachable && running === 1 && dose === 12 && overflow <= 1 && !errors.length;
  if (!ok) {
    failures++;
    console.log('\u2717 [phone interaction]', { reachable, running, dose, overflow, errors });
  } else {
    console.log(`\u2713 [phone interaction] pump reached past the sticky monitor at 375, typed dose ${dose} mcg/min`);
  }
  await page.close();
}

// Addresses that are not pages. Everything unknown used to fall through to the primer, so a stale
// link looked like a page that had lost its heading, with no tab marked current.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  const heading = async (route) => {
    await page.goto(`${base}#${route}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    return page.evaluate(() => document.querySelector('main h1')?.textContent ?? '');
  };
  const checks = [
    ['/', /primer/i],
    ['/primer', /primer/i],
    ['/drugs', /nothing at that address/i],
    ['/cases/septic', /nothing at that address/i],
    ['/Sandbox', /nothing at that address/i],
  ];
  const bad = [];
  for (const [route, want] of checks) {
    const h1 = await heading(route);
    visited++;
    if (!want.test(h1)) bad.push(`${route} -> "${h1}"`);
  }
  // The page it shows has to offer a way out of itself.
  await page.goto(`${base}#/drugs`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  const links = await page.evaluate(() => document.querySelectorAll('main a[href]').length);
  if (links < 7) bad.push(`only ${links} ways out`);
  if (bad.length || errors.length) {
    failures++;
    console.log('\u2717 [routing]', { bad, errors });
  } else {
    console.log(`\u2713 [routing] unknown addresses say so, with ${links} ways out`);
  }
  await page.close();
}

// The debrief reads the simulation, and until now only the manage tab loaded the scenario into it.
// Going straight from the admission card to the debrief therefore reported the default healthy
// adult under the heading "where the patient started": on the embolism case a mean pressure of 85
// and a wedge of 11, when the admitted patient starts at 71 with a wedge of 2. The check is the
// case's own signature — a wedge below the central venous pressure — because that is exactly what
// the healthy adult does not have, so a default patient leaking back in fails it.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  await page.addInitScript(() => localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#/cases?case=embolism`);
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /Debrief/ }).first().click();
  await page.waitForTimeout(1500);
  const read = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('tr'));
    const first = (name) => {
      const row = rows.find((r) => r.textContent.trim().startsWith(name));
      if (!row) return null;
      const cell = row.querySelectorAll('td')[0];
      return cell ? Number(cell.textContent.trim()) : null;
    };
    return { cvp: first('CVP'), wedge: first('PAOP'), map: first('MAP') };
  });
  if (read.cvp === null || read.wedge === null || !(read.wedge < read.cvp)) {
    failures++;
    console.log('\u2717 [debrief] straight to the debrief shows the wrong patient', read);
  } else {
    console.log(`\u2713 [debrief] opened without managing, and still the admitted patient (CVP ${read.cvp}, PAOP ${read.wedge})`);
  }
  await page.close();
}

// Accessibility, measured rather than asserted. A sweep with axe-core found 126 contrast failures
// across the site, every one of them the same mistake in a different place: colours tuned for a
// chart stroke, or for a white card, used as text somewhere else. The alarming value on the
// monitor was the worst of them at 2.82:1, which is the one number that has to be legible at a
// glance. This keeps the site at zero, in both themes, at both widths. The stylesheet test in
// tests/contrast.test.ts checks the tokens; this checks what the browser actually painted, which
// is the only way to catch a colour that is fine in isolation and wrong where it was used.
{
  const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core'), 'utf8');
  const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
  let found = 0;
  for (const theme of ['light', 'dark']) {
    for (const width of [1280, 375]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.addInitScript((t) => {
        localStorage.setItem('pressorlab-v2-acknowledged', 'yes');
        localStorage.setItem('pressor-theme', t);
      }, theme);
      for (const route of ['/', '/compare', '/evidence', '/model', '/sandbox']) {
        await page.goto(`${base}#${route}`);
        await page.waitForTimeout(900);
        await page.evaluate(axe);
        const result = await page.evaluate(
          async (t) => await window.axe.run(document, { runOnly: { type: 'tag', values: t } }),
          tags,
        );
        for (const violation of result.violations) {
          found += violation.nodes.length;
          const data = violation.nodes[0]?.any?.[0]?.data ?? {};
          const detail = data.fgColor ? ` ${data.fgColor} on ${data.bgColor} at ${data.contrastRatio}:1` : '';
          console.log(
            `\u2717 [a11y] ${violation.id} on ${route} (${theme}, ${width}px): ${violation.nodes.length} node(s)${detail}`,
          );
        }
      }
      // One case with the clock running: the monitor carries most of the colour.
      await page.goto(`${base}#/cases?case=cardiogenic`);
      await page.waitForTimeout(800);
      await page.getByRole('button', { name: /Manage/ }).first().click();
      await page.waitForTimeout(2200);
      await page.evaluate(axe);
      const live = await page.evaluate(
        async (t) => await window.axe.run(document, { runOnly: { type: 'tag', values: t } }),
        tags,
      );
      for (const violation of live.violations) {
        found += violation.nodes.length;
        const data = violation.nodes[0]?.any?.[0]?.data ?? {};
        const detail = data.fgColor ? ` ${data.fgColor} on ${data.bgColor} at ${data.contrastRatio}:1` : '';
        console.log(
          `\u2717 [a11y] ${violation.id} on a running case (${theme}, ${width}px): ${violation.nodes.length} node(s)${detail}`,
        );
      }
      await page.close();
    }
  }
  if (found) failures++;
  else console.log('\u2713 [a11y] no WCAG A or AA violations, both themes, desktop and phone');
}

// The disclaimer gate is the first thing anyone meets and it gates the whole application. It
// declares aria-modal, which tells a screen reader that everything behind it is inert, and it was
// not behaving that way: focus began on the body, and thirteen of fourteen presses of Tab landed
// on the page behind it. A keyboard user could tab straight past the only button in it. Note that
// this page deliberately does NOT get the acknowledged flag the rest of this script sets.
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(base);
  await page.waitForTimeout(1200);
  const inDialog = () => page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'));
  const problems = [];
  if ((await page.locator('[role=dialog]').count()) !== 1) problems.push('the gate did not appear');
  if (!(await inDialog())) problems.push('focus did not start inside it');
  let escaped = 0;
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab');
    if (!(await inDialog())) escaped++;
  }
  if (escaped) problems.push(`${escaped} of 16 tabs reached the page behind it`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  // A gate you can dismiss without answering is not a gate.
  if ((await page.locator('[role=dialog]').count()) !== 1) problems.push('Escape dismissed it unacknowledged');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  if ((await page.locator('[role=dialog]').count()) !== 0) problems.push('Enter did not accept it');
  if (problems.length) {
    failures++;
    console.log(`\u2717 [gate] ${problems.join('; ')}`);
  } else {
    console.log('\u2713 [gate] keyboard reaches the disclaimer, cannot leave it, and Escape does not dismiss it');
  }
  await page.close();
}

await browser.close();
await server.close();
console.log(failures ? `${failures} failure(s) in ${visited} page visits` : `All ${visited} page visits OK`);
process.exit(failures ? 1 : 0);
