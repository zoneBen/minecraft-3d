import { expect, test, type Page, type TestInfo } from '@playwright/test';

interface RideSnap {
  modal: string | null;
  attraction: string | null;
  prompt: { key: string; text: string; sub?: string } | null;
  player: { x: number; y: number; z: number; mode: string; yaw: number };
  park: {
    wheelRiding: boolean;
    wheelAngle: number;
    carouselRiding: boolean;
    carouselAngle: number;
    swingRiding: boolean;
    swingAngle: number;
    slideRiding: boolean;
    slideT: number;
  };
  cave: { touring: boolean; progress: number; boatX: number; boatZ: number; boatYaw: number };
  toasts: string[];
}

const boot = async (page: Page): Promise<void> => {
  await page.goto('/?debug=1&quality=low&seed=12345&date=2026-12-26', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => (window as any).__game?.debugSnapshot().screen === 'title', null, { timeout: 90_000 });
  await page.waitForTimeout(500);
  await page.locator('.title-actions .btn-primary').click();
  await page.waitForFunction(() => (window as any).__game?.debugSnapshot().modal === 'sheet');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as any).__game?.debugSnapshot().modal === null);
  await page.waitForTimeout(250);
};

const snap = (page: Page): Promise<RideSnap> => page.evaluate(() => (window as any).__game.debugSnapshot());
const teleport = async (page: Page, id: string): Promise<void> => {
  await page.evaluate((x) => (window as any).__game.debugTeleport(x), id);
  await page.waitForTimeout(350);
};
const pressE = async (page: Page): Promise<void> => {
  await page.keyboard.press('e');
  await page.waitForTimeout(220);
};
const skipAttraction = async (page: Page): Promise<void> => {
  await page.evaluate(() => (window as any).__game.debugSkipAttraction());
  await page.waitForFunction(() => (window as any).__game.debugSnapshot().attraction === null, null, { timeout: 15_000 });
  await page.waitForTimeout(250);
};
const shot = async (page: Page, info: TestInfo, name: string): Promise<void> => {
  const path = info.outputPath(`shot-${name}.png`);
  await page.screenshot({ path });
  await info.attach(name, { path, contentType: 'image/png' });
};

test('云轮乐园与萤晶溶洞：摩天轮、滑梯、旋转木马、飞椅与溶洞游船', async ({ page }, info) => {
  await boot(page);

  // 售票员阿旋在乐园入口
  await teleport(page, 'npc_axuan');
  expect((await snap(page)).prompt?.text).toContain('和阿旋说说话');
  await pressE(page);
  await page.waitForFunction(() => (window as any).__game.debugSnapshot().modal === 'dialogue');
  for (let i = 0; i < 6; i++) {
    if ((await snap(page)).modal !== 'dialogue') break;
    await pressE(page);
  }
  await page.waitForFunction(() => (window as any).__game.debugSnapshot().modal === null);

  // 摩天轮：升到半空，转完一圈回到地面
  await teleport(page, 'park_wheel');
  expect((await snap(page)).prompt?.text).toContain('乘云轮摩天轮');
  await pressE(page);
  let s = await snap(page);
  expect(s.attraction).toBe('wheel');
  expect(s.player.mode).toBe('ride');
  expect(s.park.wheelRiding).toBe(true);
  expect(s.prompt?.text).toContain('摩天轮');
  await page.waitForFunction(() => (window as any).__game.debugSnapshot().player.y > 35.5, null, { timeout: 20_000 });
  s = await snap(page);
  expect(s.player.y).toBeGreaterThan(35.5);
  expect(s.park.wheelAngle).toBeGreaterThan(0.5);
  await shot(page, info, 'park-wheel-riding');
  await skipAttraction(page);
  s = await snap(page);
  expect(s.player.mode).toBe('ground');
  expect(Math.hypot(s.player.x - 393, s.player.z - 201.5)).toBeLessThan(1.5);
  expect(s.player.y).toBeCloseTo(32, 1);
  expect(s.toasts.some((t) => t.includes('摩天轮转完一整圈'))).toBe(true);

  // 彩虹滑梯：从塔顶自动滑到草地
  await teleport(page, 'park_slide');
  s = await snap(page);
  expect(s.prompt?.text).toContain('滑彩虹滑梯');
  expect(s.player.y).toBeCloseTo(40.15, 1);
  await shot(page, info, 'park-slide-top');
  await pressE(page);
  s = await snap(page);
  expect(s.attraction).toBe('slide');
  expect(s.player.mode).toBe('ride');
  await page.waitForFunction(() => (window as any).__game.debugSnapshot().attraction === null, null, { timeout: 20_000 });
  await page.waitForTimeout(250);
  s = await snap(page);
  expect(s.player.mode).toBe('ground');
  expect(Math.hypot(s.player.x - 403.5, s.player.z - 245.5)).toBeLessThan(2.5);
  expect(s.player.y).toBeCloseTo(32, 1);
  expect(s.toasts.some((t) => t.includes('滑到草地上'))).toBe(true);

  // 旋转木马
  await teleport(page, 'park_carousel');
  expect((await snap(page)).prompt?.text).toContain('坐旋转木马');
  await pressE(page);
  s = await snap(page);
  expect(s.attraction).toBe('carousel');
  expect(s.park.carouselRiding).toBe(true);
  await page.waitForTimeout(900);
  s = await snap(page);
  expect(s.player.mode).toBe('ride');
  expect(Math.hypot(s.player.x - 416, s.player.z - 210)).toBeCloseTo(4.2, 1);
  await shot(page, info, 'park-carousel-riding');
  await skipAttraction(page);
  s = await snap(page);
  expect(s.player.mode).toBe('ground');
  expect(Math.hypot(s.player.x - 416, s.player.z - 220.5)).toBeLessThan(1.5);

  // 云朵飞椅
  await teleport(page, 'park_swing');
  expect((await snap(page)).prompt?.text).toContain('坐云朵飞椅');
  await pressE(page);
  s = await snap(page);
  expect(s.attraction).toBe('swing');
  expect(s.park.swingRiding).toBe(true);
  await page.waitForTimeout(700);
  s = await snap(page);
  expect(s.player.mode).toBe('ride');
  expect(Math.hypot(s.player.x - 428, s.player.z - 190)).toBeCloseTo(5.9, 1);
  await skipAttraction(page);
  s = await snap(page);
  expect(s.player.mode).toBe('ground');
  expect(Math.hypot(s.player.x - 428, s.player.z - 199.8)).toBeLessThan(1.5);

  // 溶洞游船：从码头进洞，经过洞厅晶石与瀑布，再原路回码头
  await teleport(page, 'cave_dock');
  s = await snap(page);
  expect(s.prompt?.text).toContain('乘溶洞游船');
  expect(s.player.y).toBeCloseTo(2.3, 1);
  await pressE(page);
  s = await snap(page);
  expect(s.attraction).toBe('boat');
  expect(s.cave.touring).toBe(true);
  expect(s.player.mode).toBe('ride');
  await page.waitForFunction(() => (window as any).__game.debugSnapshot().cave.progress > 0.12, null, { timeout: 25_000 });
  s = await snap(page);
  expect(s.player.x).toBeGreaterThan(255);
  expect(s.player.z).toBeGreaterThan(338);
  expect(s.player.y).toBeLessThan(2);
  await shot(page, info, 'cave-boat-tunnel');
  // 把游船推进到洞厅中央拍一张萤晶
  await page.evaluate(() => {
    (window as any).__game.world.cave.tourT = 12.5;
  });
  await page.waitForFunction(() => (window as any).__game.debugSnapshot().cave.progress > 0.4, null, { timeout: 10_000 });
  await page.waitForTimeout(300);
  s = await snap(page);
  expect(s.player.x).toBeGreaterThan(350);
  expect(s.toasts.some((t) => t.includes('洞厅中央'))).toBe(true);
  await shot(page, info, 'cave-boat-chamber');
  await skipAttraction(page);
  s = await snap(page);
  expect(s.player.mode).toBe('ground');
  expect(Math.hypot(s.player.x - 242, s.player.z - 335)).toBeLessThan(1.5);
  expect(s.player.y).toBeCloseTo(2.3, 1);
  expect(s.toasts.some((t) => t.includes('小船靠回溶洞码头'))).toBe(true);
  expect(s.cave.touring).toBe(false);
});
