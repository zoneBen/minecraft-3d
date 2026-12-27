import { chromium } from '@playwright/test';
import fs from 'node:fs';

const quality = process.argv[2] || 'high';
const out = 'docs/screens';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('[pageerror] ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errs.push('[console] ' + m.text());
});
const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name) => {
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log('shot', name, JSON.stringify(await page.evaluate(() => window.__game.debugSnapshot().renderer)));
};

await page.goto(`http://127.0.0.1:4173/?debug=1&quality=${quality}&seed=12345&date=2026-12-26`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game && window.__game.debugSnapshot().screen === 'title', null, { timeout: 90000 });
await wait(1800);
await shot('01-title');

await page.locator('.title-actions .btn-primary').click();
await page.waitForFunction(() => window.__game.debugSnapshot().modal === 'sheet', null, { timeout: 8000 });
await wait(500);
await page.keyboard.press('Escape');
await wait(3500);
await shot('02-morning-at-post-office');

// 滑翔（新版机翼与尾带）
await page.evaluate(() => window.__game.debugLaunch('launch_workshop'));
await wait(260);
await page.keyboard.down('w');
await wait(900);
await page.keyboard.up('w');
await shot('03-gliding');

// 风车坡（傍晚前的午后）
await page.evaluate(() => {
  window.__game.debugTeleport('npc_gushu');
  window.__game.debugSetTime(16 * 60 + 20);
  window.__game.debugSetView(152, 6, 7.5);
});
await wait(1400);
await shot('04-windmill');

// 松风岭俯瞰
await page.evaluate(() => {
  window.__game.debugTeleport('launch_ridge');
  window.__game.debugSetTime(11 * 60 + 20);
  window.__game.debugSetView(22, 7, 9.5);
});
await wait(1400);
await shot('05-ridge-lookout');

// 湖畔站·黄昏
await page.evaluate(() => {
  window.__game.debugTeleport('npc_laodu');
  window.__game.debugSetTime(18 * 60 + 15);
  window.__game.debugSetView(22, 3, 8);
});
await wait(1400);
await shot('06-station-dusk');

// 湖畔站·夜（点亮站灯）
await page.evaluate(() => {
  window.__game.debugLightHook('hook_station');
  window.__game.debugTeleport('hook_station');
  window.__game.debugSetTime(20 * 60 + 10);
  window.__game.debugSetView(12, 4, 7.5);
});
await wait(1600);
await shot('07-station-night');

// 邮局·夜（门廊灯火）
await page.evaluate(() => {
  window.__game.debugLightHook('hook_post');
  window.__game.debugTeleport('post_rest');
  window.__game.debugSetTime(21 * 60);
  window.__game.debugSetView(200, 8, 9);
});
await wait(1500);
await shot('08-post-office-night');

// 天气：细雨中的邮局坡（第 1 天 16:12 按日程为细雨）
await page.evaluate(() => {
  window.__game.debugSetWeather('auto');
  window.__game.debugTeleport('post_rest');
  window.__game.debugSetTime(16 * 60 + 12);
  window.__game.debugSetView(22, 8, 7.5);
});
await wait(5200);
await shot('09-rain-at-post-office');

// 雨中停靠湖畔站的镜湖慢车
await page.evaluate(() => {
  window.__game.debugTrainCall(30);
  window.__game.debugTeleport([-20, 246.0]);
  window.__game.debugSetView(72, 4, 8.5);
});
await wait(1700);
await shot('10-train-at-station');

// 上车：站在中间车厢北侧廊台
await page.keyboard.press('e');
await wait(1900);
await shot('11-riding-tram');
await page.evaluate(() => window.__game.debugTrainDepart());
await wait(12500);
await shot('12-riding-trestle');

// 回站下车，换薄雾/多云/晴天
await page.evaluate(() => window.__game.debugTrainCall(30));
await wait(900);
await page.keyboard.press('e');
await wait(700);
await page.evaluate(() => {
  window.__game.debugSetWeather('mist');
  window.__game.debugTeleport('launch_ridge');
  window.__game.debugSetTime(9 * 60 + 30);
  window.__game.debugSetView(22, 7, 9.5);
});
await wait(5200);
await shot('13-mist-ridge');
await page.evaluate(() => {
  window.__game.debugSetWeather('cloudy');
  window.__game.debugTeleport('launch_windmill');
  window.__game.debugSetTime(13 * 60);
  window.__game.debugSetView(152, 6, 8);
});
await wait(4500);
await shot('14-cloudy-windmill');
await page.evaluate(() => {
  window.__game.debugSetWeather('clear');
  window.__game.debugSetTime(17 * 60 + 55);
  window.__game.debugTeleport('post_rest');
  window.__game.debugSetView(22, 6, 8);
});
await wait(4000);
await shot('15-golden-post');

// 代步车：停在小路旁的青禾单车与骑行
await page.evaluate(() => {
  window.__game.debugSetWeather('clear');
  window.__game.debugSetTime(9 * 60 + 40);
});
await wait(3200);
let vs = await page.evaluate(() => window.__game.debugSnapshot().vehicles);
let bike = vs.find((v) => v.kind === 'bike');
await page.evaluate(([x, z]) => window.__game.debugTeleport([x, z + 2.4], 0.2), [bike.x, bike.z]);
await wait(3500);
await shot('23-bike-parked');
await page.keyboard.press('e');
await wait(3600);
await shot('24-bike-mounted');
await page.keyboard.down('w');
await wait(1500);
await shot('25-bike-riding');
await page.keyboard.up('w');
await wait(250);
await page.keyboard.press('e');
await wait(500);

// 卡丁车：换一辆卡丁车开一段
vs = await page.evaluate(() => window.__game.debugSnapshot().vehicles);
const kart = vs.find((v) => v.kind === 'kart');
await page.evaluate(([x, z]) => window.__game.debugTeleport([x, z + 2.6], 0.2), [kart.x, kart.z]);
await wait(4200);
await shot('26-kart-parked');
await page.keyboard.press('e');
await wait(3700);
await page.keyboard.down('w');
await page.keyboard.down('Shift');
await wait(1500);
await shot('27-kart-driving');
await page.keyboard.up('Shift');
await page.keyboard.up('w');
await wait(200);
await page.keyboard.press('e');
await wait(500);

// 地图上的代步车图例与四个车标
await page.keyboard.press('m');
await page.waitForFunction(() => window.__game.debugSnapshot().modal === 'map', null, { timeout: 5000 });
await wait(4500);
await shot('28-map-with-vehicles');
await page.keyboard.press('Escape');
await wait(300);

console.log('ERRORS', errs.length);
errs.slice(0, 8).forEach((e) => console.log(e));
await browser.close();
