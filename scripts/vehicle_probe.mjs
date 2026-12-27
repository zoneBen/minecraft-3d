import { chromium } from '@playwright/test';
import fs from 'node:fs';

const out = '.shots/vehicles';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => page.waitForTimeout(ms);
const snap = () => page.evaluate(() => window.__game.debugSnapshot());
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const prompt = async () => (await snap()).prompt;

await page.goto('http://127.0.0.1:4173/?debug=1&quality=high&seed=2468&date=2026-12-26', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game && window.__game.debugSnapshot().screen === 'title', null, { timeout: 90000 });
await wait(500);
await page.locator('.title-actions .btn-primary').click();
await page.waitForFunction(() => window.__game.debugSnapshot().modal === 'sheet', null, { timeout: 10000 });
await wait(400);
await page.keyboard.press('Escape');
await page.waitForFunction(() => window.__game.debugSnapshot().modal === null, null, { timeout: 5000 });
await wait(500);

let s = await snap();
console.log('vehicles', JSON.stringify(s.vehicles));
// map screenshot check
await page.keyboard.press('m');
await page.waitForFunction(() => window.__game.debugSnapshot().modal === 'map', null, { timeout: 5000 });
await wait(500);
await shot('00-map-vehicles');
await page.keyboard.press('Escape');
await wait(300);

// --- bike ---
const bike = s.vehicles.find((v) => v.kind === 'bike');
await page.evaluate(([x, z]) => window.__game.debugTeleport([x, z + 2.2], 0.2), [bike.x, bike.z]);
await wait(500);
console.log('near bike prompt', JSON.stringify(await prompt()));
await shot('01-bike-parked');
await page.keyboard.press('e');
await wait(700);
s = await snap();
console.log('drive bike', JSON.stringify(s.driving), 'mode', s.player.mode, 'y', s.player.y, 'prompt', JSON.stringify(s.prompt));
await shot('02-bike-mounted');
const bx0 = s.player.x;
const bz0 = s.player.z;
await page.keyboard.down('w');
await wait(1600);
await shot('03-bike-riding');
await page.keyboard.down('a');
await wait(500);
await page.keyboard.up('a');
await page.keyboard.up('w');
await wait(200);
s = await snap();
console.log('bike after ride', JSON.stringify(s.player), JSON.stringify(s.driving), 'moved', Math.hypot(s.player.x - bx0, s.player.z - bz0).toFixed(1));
await page.keyboard.press('Space');
await wait(200);
await page.keyboard.press('e');
await wait(600);
s = await snap();
console.log('bike dismount', JSON.stringify(s.player), 'driving', s.driving, 'prompt', JSON.stringify(s.prompt));
console.log('bike state in save', JSON.stringify(s.vehicles.find((v) => v.id === bike.id)));
await shot('04-bike-dismounted');

// --- kart ---
const kart = s.vehicles.find((v) => v.kind === 'kart');
await page.evaluate(([x, z]) => window.__game.debugTeleport([x, z + 2.4], 0.2), [kart.x, kart.z]);
await wait(500);
console.log('near kart prompt', JSON.stringify(await prompt()));
await shot('05-kart-parked');
await page.keyboard.press('e');
await wait(700);
await shot('06-kart-mounted');
s = await snap();
const kx0 = s.player.x;
const kz0 = s.player.z;
await page.keyboard.down('w');
await page.keyboard.down('Shift');
await wait(1700);
await shot('07-kart-riding');
await page.keyboard.up('Shift');
await page.keyboard.up('w');
s = await snap();
console.log('kart after ride', JSON.stringify(s.player), JSON.stringify(s.driving), 'moved', Math.hypot(s.player.x - kx0, s.player.z - kz0).toFixed(1));
await page.keyboard.press('Space');
await wait(150);
await page.keyboard.press('e');
await wait(500);
s = await snap();
console.log('kart dismount', JSON.stringify(s.player), 'driving', s.driving);

// refresh next day
const before = s.vehicles.map((v) => `${v.id}:${v.x.toFixed(0)},${v.z.toFixed(0)}`).join('|');
await page.evaluate(() => window.__game.debugRest('morning'));
await page.waitForFunction(() => window.__game.debugSnapshot().modal === 'dayTransition', null, { timeout: 5000 });
await page.keyboard.press('e');
await page.waitForFunction(() => window.__game.debugSnapshot().modal === 'sheet', null, { timeout: 5000 });
await wait(400);
s = await snap();
const after = s.vehicles.map((v) => `${v.id}:${v.x.toFixed(0)},${v.z.toFixed(0)}`).join('|');
console.log('day', s.day, 'vehicles refreshed:', before !== after, '\n  before', before, '\n  after ', after);

console.log('ERRORS', errors.length);
errors.slice(0, 10).forEach((e) => console.log(' ', e));
await browser.close();
