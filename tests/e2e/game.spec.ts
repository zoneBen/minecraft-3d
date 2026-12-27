import { expect, test, type Page, type TestInfo } from '@playwright/test';


interface Snap {
  screen: string;
  modal: string | null;
  day: number;
  minutes: number;
  player: { x: number; y: number; z: number; mode: string; yaw: number; gliderUnlocked: boolean };
  carry: { name: string; kind: string; fragile: boolean; state: string } | null;
  groundCrate: { x: number; z: number } | null;
  scattered: { x: number; z: number } | null;
  trackedQuestId: string | null;
  quests: Array<{ id: string; tag: string; status: string; current: number; stampId: string }>;
  stamps: Record<string, number>;
  stampTotal: number;
  rank: string;
  unlocked: string[];
  flags: Record<string, boolean>;
  stats: { completed: number; fullDays: number; expired: number; daysPlayed: number };
  prompt: { key: string; text: string; sub?: string } | null;
  audio: { unlocked: boolean; desired: string };
  riding?: boolean;
  train?: { state: string; atStation: boolean; dist: number; speed: number; nextIn: number };
  weather?: {
    kind: string;
    label: string;
    override: string | null;
    mix: { rain: number; cloudy: number; mist: number };
  };
  driving?: { id: string; kind: string; speed: number; steer: number; lean: number } | null;
  vehicles?: Array<{ id: string; kind: string; x: number; z: number; yaw: number }>;
}

const boot = async (page: Page, query = 'debug=1&quality=low&seed=12345&date=2026-12-26'): Promise<void> => {
  await page.goto(`/?${query}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => (window as any).__game?.debugSnapshot().screen === 'title', null, { timeout: 90_000 });
  await page.waitForTimeout(500);
};

const snap = (page: Page): Promise<Snap> => page.evaluate(() => (window as any).__game.debugSnapshot());
const waitModal = async (page: Page, name: string): Promise<void> => {
  await page.waitForFunction((m) => (window as any).__game?.debugSnapshot().modal === m, name);
};
const waitModalNull = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => (window as any).__game?.debugSnapshot().modal === null);
};
const teleport = async (page: Page, id: string): Promise<void> => {
  await page.evaluate((x) => (window as any).__game.debugTeleport(x), id);
  await page.waitForTimeout(300);
};
const prompt = async (page: Page) => (await snap(page)).prompt;
const pressE = async (page: Page): Promise<void> => {
  await page.keyboard.press('e');
  await page.waitForTimeout(170);
};
const closeDialogue = async (page: Page): Promise<void> => {
  for (let i = 0; i < 6; i++) {
    const s = await snap(page);
    if (s.modal !== 'dialogue') break;
    await pressE(page);
  }
  await page.waitForTimeout(180);
};
const shot = async (page: Page, info: TestInfo, name: string): Promise<void> => {
  const path = info.outputPath(`shot-${name}.png`);
  await page.screenshot({ path });
  await info.attach(name, { path, contentType: 'image/png' });
};
const launchToRingAndDrop = async (page: Page, ringId: string, altitude: number): Promise<void> => {
  await teleport(page, 'launch_workshop');
  const pr = await prompt(page);
  expect(pr?.text).toContain('起飞');
  await pressE(page);
  await page.waitForTimeout(200);
  expect((await snap(page)).player.mode).toBe('glide');
  await page.evaluate(([r, alt]) => (window as any).__game.debugFlyAboveRing(r, alt), [ringId, altitude]);
  await page.waitForTimeout(220);
  const dropPrompt = await prompt(page);
  expect(dropPrompt?.text).toContain('投下');
  await pressE(page);
  expect((await snap(page)).carry).toBeNull();
  await page.waitForFunction(
    () => (window as any).__game.debugSnapshot().modal === 'dialogue',
    null,
    { timeout: 20_000 },
  );
};

test('完整循环：教学三单 → 滑翔空投 → 满日邮戳 → 换日 → 夜灯 → 成长解锁 → 存档续玩', async ({ page }, info) => {
  await boot(page);
  await expect(page.locator('.title-main')).toHaveText('风禾邮局');
  await page.locator('.title-actions .btn-primary').click();
  await waitModal(page, 'sheet');
  await page.waitForTimeout(500);
  await shot(page, info, '01-sheet-day1');

  let s = await snap(page);
  expect(s.day).toBe(1);
  expect(s.quests.map((q) => q.tag)).toEqual(['投递', '取件', '空投']);
  expect(s.audio.unlocked).toBe(true);

  // 收起邮递单，键盘移动
  await page.keyboard.press('Escape');
  await waitModalNull(page);
  await page.waitForTimeout(300);
  const p0 = (await snap(page)).player;
  await page.keyboard.down('w');
  await page.waitForTimeout(800);
  await page.keyboard.up('w');
  await page.waitForTimeout(200);
  const p1 = (await snap(page)).player;
  expect(Math.hypot(p1.x - p0.x, p1.z - p0.z)).toBeGreaterThan(1.5);

  // 第一单：邮局柜台取信 → 铁皮
  await teleport(page, 'post_counter');
  expect((await prompt(page))?.text).toContain('拿取');
  await pressE(page);
  s = await snap(page);
  expect(s.carry?.name).toContain('信');
  await teleport(page, 'npc_tiepi');
  expect((await prompt(page))?.text).toContain('交给');
  await pressE(page);
  await waitModal(page, 'dialogue');
  await expect(page.locator('.dialogue-text')).toContainText('铁皮');
  await closeDialogue(page);
  s = await snap(page);
  expect(s.modal).toBeNull();
  expect(s.quests[0]!.status).toBe('done');
  expect(s.stampTotal).toBe(1);
  expect(s.trackedQuestId).toBe(s.quests[1]!.id);

  // 第二单：铁皮铺取易碎胶带 → 阿栗（解锁卷耳号）
  await teleport(page, 'tin_counter');
  await pressE(page);
  s = await snap(page);
  expect(s.carry).toMatchObject({ fragile: true, kind: 'package' });
  expect(s.carry?.name).toContain('胶带');
  await teleport(page, 'npc_ali');
  expect((await prompt(page))?.text).toContain('交给阿栗');
  await pressE(page);
  await waitModal(page, 'dialogue');
  await shot(page, info, '02-dialogue-unlock');
  await closeDialogue(page);
  s = await snap(page);
  expect(s.quests[1]!.status).toBe('done');
  expect(s.flags.gliderUnlocked).toBe(true);
  expect(s.player.gliderUnlocked).toBe(true);
  expect(s.stampTotal).toBe(2);

  // 第三单：工作台取课本箱 → 弹射台起飞 → 大草场空投
  await teleport(page, 'workshop_counter');
  expect((await prompt(page))?.text).toContain('课本箱');
  await pressE(page);
  s = await snap(page);
  expect(s.carry?.kind).toBe('crate');
  await teleport(page, 'launch_workshop');
  await shot(page, info, '03-launch-pad');
  await launchToRingAndDrop(page, 'ring_field', 22);
  await page.waitForTimeout(350);
  await shot(page, info, '04-dialogue-fullday');
  await closeDialogue(page);
  s = await snap(page);
  expect(s.quests.every((q) => q.status === 'done')).toBe(true);
  expect(s.stampTotal).toBe(4);
  expect(s.stats.completed).toBe(3);
  expect(s.stats.fullDays).toBe(1);

  // 邮戳集 + 地图
  await page.keyboard.press('b');
  await waitModal(page, 'stamps');
  await page.waitForTimeout(350);
  await expect(page.locator('.book-progress-num')).toHaveText('4');
  await shot(page, info, '05-stampbook-day1');
  await page.keyboard.press('Escape');
  await waitModalNull(page);
  await page.keyboard.press('m');
  await waitModal(page, 'map');
  await page.waitForTimeout(350);
  await expect(page.locator('.map-canvas')).toBeVisible();
  await shot(page, info, '06-map');
  await page.keyboard.press('Escape');
  await waitModalNull(page);

  // 邮局长椅歇到入夜，再歇到明早 → 换日过场 → 第 2 天邮递单
  await teleport(page, 'post_rest');
  expect((await prompt(page))?.text).toContain('长椅');
  await pressE(page);
  await waitModal(page, 'rest');
  await page.locator('.rest-option').first().click();
  await waitModalNull(page);
  await page.waitForTimeout(500);
  s = await snap(page);
  expect(s.minutes).toBeGreaterThanOrEqual(19 * 60 + 30);
  await page.waitForTimeout(700);
  await shot(page, info, '07-dusk-at-post');
  await pressE(page);
  await waitModal(page, 'rest');
  await expect(page.locator('.rest-option').first()).toBeDisabled();
  await page.locator('.rest-option').nth(1).click();
  await waitModal(page, 'dayTransition');
  await page.waitForTimeout(500);
  await shot(page, info, '08-day-transition');
  await waitModal(page, 'sheet');
  await page.waitForTimeout(500);
  s = await snap(page);
  expect(s.day).toBe(2);
  expect(s.minutes).toBeLessThan(8 * 60);
  expect(s.quests.map((q) => q.tag)).toEqual(['投递', '入夜', '空投']);
  expect(s.stampTotal).toBe(4);
  await shot(page, info, '09-sheet-day2');
  await page.keyboard.press('Escape');
  await waitModalNull(page);

  // 第 2 天：投递老渡 + 空投湖畔草坪
  await teleport(page, 'post_counter');
  await pressE(page);
  await teleport(page, 'npc_laodu');
  await pressE(page);
  await waitModal(page, 'dialogue');
  await closeDialogue(page);
  await teleport(page, 'workshop_counter');
  await pressE(page);
  await launchToRingAndDrop(page, 'ring_lawn', 20);
  await closeDialogue(page);

  // 入夜单：白天挂灯被拒 → 歇到入夜 → 挂灯成功并点亮
  await teleport(page, 'post_lamp_rack');
  expect((await prompt(page))?.text).toContain('站灯');
  await pressE(page);
  expect((await snap(page)).carry?.kind).toBe('lamp');
  await teleport(page, 'hook_station');
  await pressE(page);
  await page.waitForTimeout(250);
  expect((await snap(page)).quests.find((q) => q.tag === '入夜')?.status).toBe('active');
  await expect(page.locator('.toast-host')).toContainText('白天挂上去看不出亮不亮');
  await page.evaluate(() => (window as any).__game.debugRest('night'));
  await page.waitForTimeout(900);
  await pressE(page);
  await waitModal(page, 'dialogue');
  await closeDialogue(page);
  await page.waitForTimeout(400);
  s = await snap(page);
  expect(s.quests.find((q) => q.tag === '入夜')?.status).toBe('done');
  expect(s.flags['lamp:hook_station']).toBe(true);
  expect(s.stampTotal).toBe(8);
  expect(s.rank).toBe('青禾邮差');
  expect(s.unlocked).toContain('charm-acorn');
  await page.waitForTimeout(700);
  await shot(page, info, '10-night-station-lamp');

  await page.keyboard.press('b');
  await waitModal(page, 'stamps');
  await page.waitForTimeout(400);
  await expect(page.locator('.book-progress-num')).toHaveText('8');
  await expect(page.locator('.growth-unlocks')).toContainText('橡果');
  await shot(page, info, '11-stampbook-growth');
  await page.keyboard.press('Escape');
  await waitModalNull(page);

  // 刷新后「继续旅程」恢复进度
  const before = await snap(page);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => (window as any).__game?.debugSnapshot().screen === 'title', null, { timeout: 90_000 });
  await page.waitForTimeout(700);
  await expect(page.locator('.title-actions .btn-primary')).toContainText('继续旅程');
  await expect(page.locator('.title-actions .btn-primary')).toContainText('第 2 天');
  await page.locator('.title-actions .btn-primary').click();
  await page.waitForTimeout(700);
  s = await snap(page);
  expect(s.day).toBe(2);
  expect(s.stampTotal).toBe(8);
  expect(s.quests.every((q) => q.status === 'done')).toBe(true);
  expect(s.flags['lamp:hook_station']).toBe(true);
  expect(s.stats.fullDays).toBe(2);
  expect(Math.abs(s.player.x - before.player.x)).toBeLessThan(3);
  expect(Math.abs(s.player.z - before.player.z)).toBeLessThan(3);

  // 暂停 → 设置：修改界面字号并持久化
  await page.keyboard.press('Escape');
  await waitModal(page, 'pause');
  await page.waitForTimeout(250);
  await shot(page, info, '12-pause');
  await page.locator('.pause-btn', { hasText: '设置' }).click();
  await waitModal(page, 'settings');
  await page.waitForTimeout(250);
  await shot(page, info, '13-settings');
  await page.locator('.segmented-btn', { hasText: '较大' }).click();
  await page.waitForTimeout(150);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('fenghe.settings.v1') || '{}'));
  expect(saved.uiScale).toBe('large');
  await page.keyboard.press('Escape');
  await waitModal(page, 'pause');
  await page.keyboard.press('Escape');
  await waitModalNull(page);

  // 回到标题再「继续旅程」：应读到最新进度（而不是启动时的旧存档）
  await page.keyboard.press('Escape');
  await waitModal(page, 'pause');
  await page.locator('.text-link', { hasText: '回到标题' }).click();
  await page.waitForFunction(() => (window as any).__game.debugSnapshot().screen === 'title', null, { timeout: 10_000 });
  await page.waitForTimeout(500);
  await expect(page.locator('.title-actions .btn-primary')).toContainText('继续旅程');
  await page.locator('.title-actions .btn-primary').click();
  await page.waitForTimeout(700);
  s = await snap(page);
  expect(s.day).toBe(2);
  expect(s.stampTotal).toBe(8);
  expect(s.quests.every((q) => q.status === 'done')).toBe(true);
});

test('损坏存档：自动备份并提示，不影响新游戏', async ({ browser }, info) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    try {
      localStorage.setItem('fenghe.save.v1', '{broken json');
    } catch {
      /* ignore */
    }
  });
  await boot(page, 'debug=1&quality=low&seed=77');
  const raw = await page.evaluate(() => ({
    save: localStorage.getItem('fenghe.save.v1'),
    backup: localStorage.getItem('fenghe.save.v1.bak'),
  }));
  expect(raw.save).toBeNull();
  expect(raw.backup).toBe('{broken json');
  await expect(page.locator('.toast-host')).toContainText('存档读取失败');
  expect(errors).toEqual([]);
  await page.screenshot({ path: info.outputPath('shot-corrupt-save.png') });
  // 仍可正常开始新游戏
  await page.locator('.title-actions .btn-primary').click();
  await waitModal(page, 'sheet');
  expect((await snap(page)).day).toBe(1);
  await context.close();
});

test('兜底与边界：易碎品落水散落捡回、空投偏了捡回拎进圈、未完成单次日作废', async ({ page }) => {
  await boot(page, 'debug=1&quality=low&seed=2468&date=2026-12-26');
  await page.locator('.title-actions .btn-primary').click();
  await waitModal(page, 'sheet');
  await page.keyboard.press('Escape');
  await waitModalNull(page);

  // 完成第一单
  await teleport(page, 'post_counter');
  await pressE(page);
  await teleport(page, 'npc_tiepi');
  await pressE(page);
  await waitModal(page, 'dialogue');
  await closeDialogue(page);

  // 取易碎胶带，跳进镜湖 → 被送回岸边，胶带摔散
  await teleport(page, 'tin_counter');
  await pressE(page);
  expect((await snap(page)).carry?.fragile).toBe(true);
  await page.evaluate(() => (window as any).__game.debugTeleport([0, 330]));
  await page.waitForTimeout(900);
  let s = await snap(page);
  expect(s.carry?.state).toBe('scattered');
  expect(s.scattered).not.toBeNull();
  expect(s.player.y).toBeGreaterThan(0);
  const dryLand = await page.evaluate(
    ([x, z]) => (window as any).__game.world.hf.getHeight(x, z) as number,
    [s.player.x, s.player.z],
  );
  expect(dryLand).toBeGreaterThan(0.3);
  expect(Math.hypot(s.player.x - 0, s.player.z - 330)).toBeGreaterThan(8);
  await expect(page.locator('.toast-host')).toContainText('摔散了');
  // 回去捡起
  const spot = s.scattered!;
  await page.evaluate(([x, z]) => (window as any).__game.debugTeleport([x, z]), [spot.x, spot.z]);
  await page.waitForTimeout(350);
  expect((await prompt(page))?.text).toContain('捡起');
  await pressE(page);
  s = await snap(page);
  expect(s.carry?.state).toBe('ok');
  expect(s.scattered).toBeNull();
  // 送给阿栗，解锁卷耳号
  await teleport(page, 'npc_ali');
  await pressE(page);
  await waitModal(page, 'dialogue');
  await closeDialogue(page);
  s = await snap(page);
  expect(s.quests[1]!.status).toBe('done');
  expect(s.flags.gliderUnlocked).toBe(true);

  // 空投：取箱、弹射、故意飞过头再投 → 箱子落在圈外
  await teleport(page, 'workshop_counter');
  await pressE(page);
  await teleport(page, 'launch_workshop');
  await pressE(page);
  await page.waitForTimeout(220);
  expect((await snap(page)).player.mode).toBe('glide');
  await page.evaluate(() => (window as any).__game.debugFlyAboveRing('ring_field', 18));
  await page.waitForTimeout(1050);
  await pressE(page);
  await page.waitForFunction(
    () => {
      const d = (window as any).__game.debugSnapshot();
      return d.groundCrate !== null || d.modal === 'dialogue';
    },
    null,
    { timeout: 20_000 },
  );
  s = await snap(page);
  expect(s.modal).toBeNull();
  expect(s.quests[2]!.status).toBe('active');
  expect(s.groundCrate).not.toBeNull();
  expect(s.carry).toBeNull();
  await expect(page.locator('.toast-host')).toContainText('圈外');

  // 去把箱子抱起来，再走进粉笔圈 → 完成
  const crate = s.groundCrate!;
  await page.evaluate(([x, z]) => (window as any).__game.debugTeleport([x, z]), [crate.x, crate.z]);
  await page.waitForTimeout(350);
  expect((await prompt(page))?.text).toContain('抱起箱子');
  await pressE(page);
  s = await snap(page);
  expect(s.carry?.kind).toBe('crate');
  expect(s.groundCrate).toBeNull();
  await teleport(page, 'ring_field');
  await page.waitForTimeout(400);
  await waitModal(page, 'dialogue');
  await closeDialogue(page);
  await page.waitForTimeout(300);
  s = await snap(page);
  expect(s.quests.every((q) => q.status === 'done')).toBe(true);
  expect(s.stampTotal).toBe(4);

  // 歇到第 2 天，三单什么都不做，再直接歇到明早：三单作废但不影响邮戳，且第 3 天照常出新单
  await teleport(page, 'post_rest');
  await pressE(page);
  await waitModal(page, 'rest');
  await page.locator('.rest-option').nth(1).click();
  await waitModal(page, 'dayTransition');
  await pressE(page); // 跳过过场
  await waitModal(page, 'sheet');
  await page.waitForTimeout(300);
  s = await snap(page);
  expect(s.day).toBe(2);
  expect(s.quests).toHaveLength(3);
  expect(s.stats.expired).toBe(0);
  await page.keyboard.press('Escape');
  await waitModalNull(page);
  await teleport(page, 'post_rest');
  await pressE(page);
  await waitModal(page, 'rest');
  await page.locator('.rest-option').nth(1).click();
  await waitModal(page, 'dayTransition');
  await pressE(page);
  await waitModal(page, 'sheet');
  await page.waitForTimeout(300);
  s = await snap(page);
  expect(s.day).toBe(3);
  expect(s.quests).toHaveLength(3);
  expect(s.stats.expired).toBe(3);
  expect(s.stampTotal).toBe(4);
  expect(s.quests.every((q) => q.status === 'active')).toBe(true);
});


test('天气与慢车：细雨/多云/薄雾切换，慢车停靠上车、行驶与下车', async ({ page }, info) => {
  await boot(page, 'debug=1&quality=low&seed=2468&date=2026-12-26');
  await page.locator('.title-actions .btn-primary').click();
  await waitModal(page, 'sheet');
  await page.waitForTimeout(300);
  // 第 1 天清晨固定晴朗
  await expect(page.locator('.weather-label')).toHaveText('晴朗');
  let s = await snap(page);
  expect(s.weather?.kind).toBe('clear');
  await page.keyboard.press('Escape');
  await waitModalNull(page);

  // 白天下午 16:05 按第 1 天日程转细雨
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.debugTeleport('post_rest');
    g.debugSetTime(16 * 60 + 5);
    g.debugSetView(22, 8, 7.5);
  });
  await page.waitForFunction(
    () => {
      const w = (window as any).__game.debugSnapshot().weather;
      return w?.kind === 'rain' && w.mix.rain > 0.8;
    },
    null,
    { timeout: 12_000 },
  );
  s = await snap(page);
  expect(s.weather?.label).toBe('细雨');
  await expect(page.locator('.weather-label')).toHaveText('细雨');
  expect(
    await page.evaluate(() => {
      const w = (window as any).__game.world.weather;
      return w.rainLines.visible && w.rainMat.opacity > 0.15;
    }),
  ).toBe(true);
  await page.waitForTimeout(400);
  await shot(page, info, '14-rain-at-post-office');

  // 薄雾 → 多云 → 自动（回到按时刻决定）
  await page.evaluate(() => (window as any).__game.debugSetWeather('mist'));
  await page.waitForFunction(
    () => {
      const w = (window as any).__game.debugSnapshot().weather;
      return w?.kind === 'mist' && w.mix.mist > 0.75;
    },
    null,
    { timeout: 12_000 },
  );
  await expect(page.locator('.weather-label')).toHaveText('薄雾');
  await page.evaluate(() => (window as any).__game.debugSetWeather('cloudy'));
  await page.waitForFunction(
    () => {
      const w = (window as any).__game.debugSnapshot().weather;
      return w?.kind === 'cloudy' && w.mix.cloudy > 0.75;
    },
    null,
    { timeout: 12_000 },
  );
  await expect(page.locator('.weather-label')).toHaveText('多云');
  await page.evaluate(() => (window as any).__game.debugSetWeather('auto'));
  await page.waitForTimeout(350);
  s = await snap(page);
  expect(s.weather?.override).toBeNull();
  expect(s.weather?.kind).toBe('rain');
  // 21:00 按日程回到晴朗
  await page.evaluate(() => (window as any).__game.debugSetTime(21 * 60));
  await page.waitForTimeout(500);
  await expect(page.locator('.weather-label')).toHaveText('晴朗');

  // 慢车：叫到湖畔站 → 站台上车
  await page.evaluate(() => {
    const g = (window as any).__game;
    g.debugTrainCall(24);
    g.debugTeleport([-20, 246.0]);
  });
  await page.waitForTimeout(450);
  let pr = (await snap(page)).prompt;
  expect(pr?.text).toContain('乘慢车');
  await shot(page, info, '15-train-at-station');
  await pressE(page);
  s = await snap(page);
  expect(s.riding).toBe(true);
  expect(s.player.mode).toBe('ride');
  expect(s.player.y).toBeGreaterThan(6);
  pr = s.prompt;
  expect(pr?.text).toContain('下车');
  await page.waitForTimeout(500);
  await shot(page, info, '16-riding-tram');
  const startX = s.player.x;

  // 发车：沿轨道向东移动，行驶中不能下车
  await page.evaluate(() => (window as any).__game.debugTrainDepart());
  await page.waitForTimeout(350);
  s = await snap(page);
  expect(s.train?.state).toBe('runOut');
  await page.waitForTimeout(2300);
  s = await snap(page);
  expect(s.player.x).toBeLessThan(startX - 3);
  expect(s.player.mode).toBe('ride');
  expect(s.prompt?.text).toContain('行驶中');
  await pressE(page);
  expect((await snap(page)).riding).toBe(true);
  await shot(page, info, '17-riding-trestle');

  // 回到湖畔站停稳 → 按 E 下车
  await page.evaluate(() => (window as any).__game.debugTrainCall(20));
  await page.waitForTimeout(800);
  pr = (await snap(page)).prompt;
  expect(pr?.text).toContain('在湖畔站下车');
  await pressE(page);
  s = await snap(page);
  expect(s.riding).toBe(false);
  expect(s.player.mode).toBe('ground');
  expect(Math.abs(s.player.x + 20)).toBeLessThan(2);
  expect(Math.abs(s.player.z - 246.2)).toBeLessThan(1);
  await page.waitForTimeout(300);
  expect((await snap(page)).prompt?.text).toContain('乘慢车');

  // 车开走后只能看时刻表（不会误上车）；停靠倒计时结束会自动发车
  await page.evaluate(() => (window as any).__game.debugTrainDepart());
  await page.waitForTimeout(350);
  pr = (await snap(page)).prompt;
  expect(pr?.text).toContain('时刻表');
  await pressE(page);
  s = await snap(page);
  expect(s.riding).toBe(false);
  await expect(page.locator('.toast-host')).toContainText('镜湖慢车');
  await page.evaluate(() => (window as any).__game.debugTrainCall(0.35));
  await page.waitForTimeout(1200);
  s = await snap(page);
  expect(s.train?.state).toBe('runOut');
});


test('代步车：自行车与卡丁车刷新在随机位置，可驾驶、转向、按铃鸣笛与下车，换日重新刷新', async ({ page }, info) => {
  await boot(page, 'debug=1&quality=low&seed=2468&date=2026-12-26');
  await page.locator('.title-actions .btn-primary').click();
  await waitModal(page, 'sheet');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await waitModalNull(page);
  await page.waitForTimeout(350);

  let s = await snap(page);
  expect(s.vehicles).toHaveLength(4);
  expect(s.vehicles!.filter((v) => v.kind === 'bike')).toHaveLength(2);
  expect(s.vehicles!.filter((v) => v.kind === 'kart')).toHaveLength(2);
  expect(new Set(s.vehicles!.map((v) => v.id)).size).toBe(4);
  for (const v of s.vehicles!) {
    expect(Number.isFinite(v.x) && Number.isFinite(v.z) && Number.isFinite(v.yaw)).toBe(true);
    // 都落在可行走山谷内、不在湖心/弹射塔上
    const ground = await page.evaluate(
      ([x, z]) => (window as any).__game.world.hf.getHeight(x, z) as number,
      [v.x, v.z],
    );
    expect(ground).toBeGreaterThanOrEqual(0.9);
    expect(Math.hypot(v.x, v.z)).toBeLessThan(560);
  }
  expect(s.driving).toBeNull();

  // —— 自行车 ——
  const bike = s.vehicles!.find((v) => v.kind === 'bike')!;
  await page.evaluate(([x, z]) => (window as any).__game.debugTeleport([x, z + 2.2], 0.2), [bike.x, bike.z]);
  await page.waitForTimeout(400);
  expect((await snap(page)).prompt?.text).toContain('骑上青禾单车');
  await pressE(page);
  s = await snap(page);
  expect(s.driving?.kind).toBe('bike');
  expect(s.player.mode).toBe('drive');
  expect(s.prompt?.text).toContain('下车');
  const bx0 = s.player.x;
  const bz0 = s.player.z;
  await page.keyboard.down('w');
  await page.waitForTimeout(1400);
  s = await snap(page);
  expect(Math.hypot(s.player.x - bx0, s.player.z - bz0)).toBeGreaterThan(3.5);
  expect(s.driving!.speed).toBeGreaterThan(3);
  // A 左转 → 朝向变化
  const yaw0 = s.player.yaw;
  await page.keyboard.down('a');
  await page.waitForTimeout(500);
  await page.keyboard.up('a');
  s = await snap(page);
  expect(Math.abs(s.player.yaw - yaw0)).toBeGreaterThan(0.15);
  expect(s.driving!.steer).toBeGreaterThan(0.3);
  // Shift 加把劲超过普通最高速
  await page.keyboard.down('Shift');
  await page.waitForTimeout(950);
  s = await snap(page);
  expect(s.driving!.speed).toBeGreaterThan(8.2);
  await page.keyboard.up('Shift');
  await page.keyboard.up('w');
  // 按铃不报错
  await page.keyboard.press('Space');
  await page.waitForTimeout(120);
  await shot(page, info, '18-bike-riding');
  // 下车
  await pressE(page);
  s = await snap(page);
  expect(s.driving).toBeNull();
  expect(s.player.mode).toBe('ground');
  const parkedBike = s.vehicles!.find((v) => v.id === bike.id)!;
  expect(Math.hypot(parkedBike.x - s.player.x, parkedBike.z - s.player.z)).toBeLessThan(4.5);

  // —— 卡丁车 ——
  const kart = s.vehicles!.find((v) => v.kind === 'kart')!;
  await page.evaluate(([x, z]) => (window as any).__game.debugTeleport([x, z + 2.4], 0.2), [kart.x, kart.z]);
  await page.waitForTimeout(400);
  expect((await snap(page)).prompt?.text).toContain('驾驶铁皮卡丁车');
  await pressE(page);
  s = await snap(page);
  expect(s.driving?.kind).toBe('kart');
  expect(s.player.mode).toBe('drive');
  const kx0 = s.player.x;
  const kz0 = s.player.z;
  await page.keyboard.down('w');
  await page.keyboard.down('Shift');
  await page.waitForTimeout(1600);
  await page.keyboard.up('Shift');
  await page.keyboard.up('w');
  s = await snap(page);
  expect(Math.hypot(s.player.x - kx0, s.player.z - kz0)).toBeGreaterThan(5);
  expect(s.driving!.speed).toBeGreaterThan(7);
  await page.keyboard.press('Space');
  await page.waitForTimeout(100);
  await shot(page, info, '19-kart-driving');
  await pressE(page);
  s = await snap(page);
  expect(s.driving).toBeNull();
  expect(s.player.mode).toBe('ground');
  const parkedKart = s.vehicles!.find((v) => v.id === kart.id)!;
  expect(Math.hypot(parkedKart.x - kx0, parkedKart.z - kz0)).toBeGreaterThan(5);

  // —— 歇到明早：4 辆代步车刷新到新位置 ——
  const before = s.vehicles!.map((v) => `${v.id}:${v.x.toFixed(1)},${v.z.toFixed(1)}`).join('|');
  await page.evaluate(() => (window as any).__game.debugRest('morning'));
  await waitModal(page, 'dayTransition');
  await page.keyboard.press('e');
  await waitModal(page, 'sheet');
  await page.waitForTimeout(300);
  s = await snap(page);
  expect(s.day).toBe(2);
  expect(s.vehicles).toHaveLength(4);
  const after = s.vehicles!.map((v) => `${v.id}:${v.x.toFixed(1)},${v.z.toFixed(1)}`).join('|');
  expect(after).not.toBe(before);
  let movedCount = 0;
  for (const v of s.vehicles!) {
    const old = before.split('|').find((x) => x.startsWith(`${v.id}:`))!;
    const [ox, oz] = old.split(':')[1]!.split(',').map(Number) as [number, number];
    if (Math.hypot(v.x - ox, v.z - oz) > 3) movedCount++;
  }
  expect(movedCount).toBeGreaterThanOrEqual(3);
  await page.keyboard.press('Escape');
  await waitModalNull(page);
  // 地图上也能看到代步车图例与图标
  await page.keyboard.press('m');
  await waitModal(page, 'map');
  await page.waitForTimeout(350);
  await shot(page, info, '20-map-with-vehicles');
  await page.keyboard.press('Escape');
  await waitModalNull(page);
});
