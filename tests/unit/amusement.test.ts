import { describe, expect, it } from 'vitest';
import {
  ArcPath,
  BOAT_PATH,
  CAROUSEL_HORSE_RADIUS,
  SLIDE_PATH,
  SWING_CHAIR_RADIUS,
  carouselSeatPose,
  sampleBoat,
  sampleSlide,
  swingSeatPose,
  wheelSeatPose,
} from '../../src/core/amusement';
import {
  ANCHORS,
  CAVE,
  CAVE_DOCK_DECK,
  PARK,
  RAMP_SLIDE,
  SLIDE_TOWER,
  getAnchor,
  getSurfaceHeightAt,
} from '../../src/core/world/blueprint';
import { Heightfield } from '../../src/core/world/heightfield';

const hf = new Heightfield();

describe('云轮乐园地形与设施表面', () => {
  it('flattens the park pad at its design height', () => {
    for (const [x, z] of [
      [PARK.x, PARK.z],
      [PARK.wheel.x, PARK.wheel.z],
      [PARK.carousel.x, PARK.carousel.z],
      [PARK.swing.x, PARK.swing.z],
      [PARK.gate.x, PARK.gate.z],
    ] as Array<[number, number]>) {
      expect(hf.getHeight(x, z)).toBeCloseTo(PARK.y, 1);
      expect(hf.getSlope(x, z)).toBeLessThan(0.05);
    }
  });

  it('offers walkable stairs and a tower-top platform for the slide', () => {
    expect(SLIDE_TOWER.top).toBeGreaterThan(PARK.y + 7);
    expect(getSurfaceHeightAt(SLIDE_TOWER.x, SLIDE_TOWER.z, 40)).toBeCloseTo(SLIDE_TOWER.top, 3);
    expect(getSurfaceHeightAt(SLIDE_TOWER.x, SLIDE_TOWER.z, 32)).toBeNull();
    const midX = (RAMP_SLIDE.ax + RAMP_SLIDE.bx) / 2;
    const midZ = (RAMP_SLIDE.az + RAMP_SLIDE.bz) / 2;
    const midY = getSurfaceHeightAt(midX, midZ, 40);
    expect(midY).not.toBeNull();
    if (midY !== null) {
      expect(midY).toBeGreaterThan(RAMP_SLIDE.ya + 2);
      expect(midY).toBeLessThan(RAMP_SLIDE.yb - 2);
    }
    // 楼梯底端与乐园地面衔接
    const startY = getSurfaceHeightAt(RAMP_SLIDE.ax, RAMP_SLIDE.az, 33);
    expect(startY).toBeCloseTo(RAMP_SLIDE.ya, 2);
  });

  it('exposes anchors for every ride and the cave dock', () => {
    for (const id of ['park_wheel', 'park_carousel', 'park_swing', 'park_slide', 'cave_dock', 'npc_axuan']) {
      const a = getAnchor(id);
      expect(Math.hypot(a.x, a.z)).toBeLessThan(560);
    }
    expect(ANCHORS.filter((a) => a.kind === 'ride').length).toBeGreaterThanOrEqual(3);
  });
});

describe('萤晶溶洞与水道', () => {
  it('carves the cave hall and channel below the water surface', () => {
    expect(hf.getHeight(CAVE.center.x, CAVE.center.z)).toBeLessThan(-4);
    for (const [x, z] of CAVE.channel) {
      expect(hf.getHeight(x, z)).toBeLessThan(-2);
    }
    // 洞口与洞厅之间连通
    expect(hf.getHeight(300, 345)).toBeLessThan(-2);
  });

  it('keeps the boat route entirely on water and returns to the dock', () => {
    expect(BOAT_PATH.total).toBeGreaterThan(150);
    let deepestShallow = -Infinity;
    for (let i = 0; i <= 200; i++) {
      const p = sampleBoat(i / 200);
      deepestShallow = Math.max(deepestShallow, hf.getHeight(p.x, p.z));
    }
    expect(deepestShallow).toBeLessThan(-0.8);
    const start = sampleBoat(0);
    const end = sampleBoat(1);
    expect(Math.hypot(start.x - CAVE.boatDock.x, start.z - CAVE.boatDock.z)).toBeLessThan(0.6);
    expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeLessThan(0.6);
    // 途中确实进到洞厅
    let maxX = -Infinity;
    for (let i = 0; i <= 100; i++) maxX = Math.max(maxX, sampleBoat(i / 100).x);
    expect(maxX).toBeGreaterThan(CAVE.center.x + 8);
  });

  it('has a pier deck above the water connected to the dock pad', () => {
    expect(getSurfaceHeightAt(CAVE_DOCK_DECK.x, CAVE_DOCK_DECK.z, 3)).toBeCloseTo(CAVE.pier.top, 3);
    expect(hf.getHeight(CAVE.dock.x, CAVE.dock.z)).toBeCloseTo(CAVE.dock.y, 1);
    expect(getSurfaceHeightAt(CAVE_DOCK_DECK.x, CAVE_DOCK_DECK.z, 0)).toBeNull();
    // 码头地面与栈桥东缘相邻
    const edge = CAVE.pier.x + CAVE.pier.hx;
    expect(CAVE.dock.x - edge).toBeLessThan(4);
    expect(hf.getHeight(edge + 2, CAVE.pier.z - CAVE.pier.hz + 0.5)).toBeCloseTo(CAVE.dock.y, 1);
  });
});

describe('游乐设施乘坐姿态', () => {
  it('lifts the Ferris wheel cabin from the bottom to the top and back', () => {
    const bottom = wheelSeatPose(0);
    const quarter = wheelSeatPose(0.25);
    const top = wheelSeatPose(0.5);
    const threeQuarter = wheelSeatPose(0.75);
    const back = wheelSeatPose(1);
    const ground = PARK.y + PARK.wheel.hubHeight - PARK.wheel.radius - 2.93;
    const peak = PARK.y + PARK.wheel.hubHeight + PARK.wheel.radius - 2.93;
    expect(bottom.y).toBeCloseTo(ground, 5);
    expect(top.y).toBeCloseTo(peak, 5);
    expect(peak - ground).toBeCloseTo(PARK.wheel.radius * 2, 5);
    expect(quarter.x).toBeCloseTo(PARK.wheel.x + PARK.wheel.radius, 5);
    expect(threeQuarter.x).toBeCloseTo(PARK.wheel.x - PARK.wheel.radius, 5);
    expect(back.y).toBeCloseTo(bottom.y, 5);
    expect(back.x).toBeCloseTo(bottom.x, 5);
    // 所有座舱都绕同一个轮心转动
    for (let i = 0; i <= 10; i++) {
      const p = wheelSeatPose(i / 10);
      expect(p.z).toBeCloseTo(PARK.wheel.z, 6);
      const dx = p.x - PARK.wheel.x;
      const dy = p.y - (PARK.y + PARK.wheel.hubHeight - 2.93);
      expect(Math.hypot(dx, dy)).toBeCloseTo(PARK.wheel.radius, 4);
    }
  });

  it('keeps carousel and swing riders on their circular paths', () => {
    for (const a of [0, 0.7, 2.1, 4.4]) {
      const c = carouselSeatPose(a);
      expect(Math.hypot(c.x - PARK.carousel.x, c.z - PARK.carousel.z)).toBeCloseTo(CAROUSEL_HORSE_RADIUS, 4);
      expect(c.y).toBeGreaterThan(PARK.y + 1);
      expect(c.yaw).toBeCloseTo(a + Math.PI / 2, 5);
      const s = swingSeatPose(a);
      expect(Math.hypot(s.x - PARK.swing.x, s.z - PARK.swing.z)).toBeCloseTo(SWING_CHAIR_RADIUS, 4);
      expect(s.y).toBeGreaterThan(PARK.y + 1);
      expect(s.yaw).toBeCloseTo(a + Math.PI / 2, 5);
    }
  });

  it('slides from the tower top down to the park lawn', () => {
    expect(SLIDE_PATH.total).toBeGreaterThan(20);
    const start = sampleSlide(0);
    const end = sampleSlide(1);
    expect(start.x).toBeCloseTo(PARK.slide.x, 0);
    expect(start.y).toBeGreaterThan(PARK.slide.top - 0.5);
    expect(end.y).toBeLessThan(PARK.y + 0.5);
    expect(Math.hypot(end.x - PARK.slide.alight.x, end.z - PARK.slide.alight.z)).toBeLessThan(3.5);
    let prevY = start.y;
    for (let i = 1; i <= 20; i++) {
      const p = sampleSlide(i / 20);
      expect(p.y).toBeLessThanOrEqual(prevY + 0.1);
      prevY = p.y;
    }
    expect(start.speed).toBeGreaterThan(4);
  });

  it('samples an arc-length parameterised path evenly', () => {
    const path = new ArcPath([
      [0, 0, 0],
      [10, 0, 0],
      [20, 0, 0],
    ]);
    expect(path.total).toBeCloseTo(20, 3);
    expect(path.sample(0).x).toBeCloseTo(0, 4);
    expect(path.sample(0.5).x).toBeCloseTo(10, 1);
    expect(path.sample(1).x).toBeCloseTo(20, 4);
    expect(path.sample(-1).x).toBeCloseTo(0, 4);
    expect(path.sample(2).x).toBeCloseTo(20, 4);
  });
});
