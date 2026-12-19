import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
const server = await createServer({ root: '/home/user/pressorlab', server: { port: 4191, strictPort: true }, logLevel: 'silent' });
await server.listen();
const base = 'http://localhost:4191/v2/';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const out = '/tmp/claude-0/s/039820389776/scratchpad';
const shots = [
  ['v2-admit-phone', '/cases?case=cardiogenic', 375, 812, 'light', false],
  ['v2-manage-phone', '/cases?case=cardiogenic', 375, 812, 'dark', true],
  ['v2-manage-wide', '/cases?case=cardiogenic', 1280, 900, 'dark', true],
  ['v2-admit-wide', '/cases?case=septic', 1280, 900, 'light', false],
];
for (const [name, route, w, h, theme, start] of shots) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
  await page.goto(`${base}#${route}`);
  await page.waitForTimeout(500);
  await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
  if (start) {
    await page.getByRole('button', { name: /Start the clock/ }).click();
    await page.waitForTimeout(600);
    const pump = page.locator('.pump').first();
    await pump.getByRole('button', { name: 'Start' }).click().catch(() => {});
    await page.waitForTimeout(2500);
  }
  await page.screenshot({ path: resolve(out, `${name}.png`), fullPage: !start });
  await page.close();
}
// keyboard focus check
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.addInitScript(() => window.localStorage.setItem('pressorlab-v2-acknowledged', 'yes'));
await page.goto(`${base}#/cases?case=septic`);
await page.waitForTimeout(500);
let unfocusable = 0, total = 0;
for (let i = 0; i < 40; i++) {
  await page.keyboard.press('Tab');
  const info = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const s = getComputedStyle(el);
    return { tag: el.tagName, outline: s.outlineWidth, matches: el.matches(':focus-visible') };
  });
  if (!info) continue;
  total++;
  if (info.matches && (info.outline === '0px' || info.outline === 'medium')) unfocusable++;
}
console.log('focusable reached:', total, 'without a ring:', unfocusable);
await browser.close();
await server.close();
